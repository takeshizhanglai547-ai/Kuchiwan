"""頭・手・眼・歯・眉・まつげのパーツ化。頭は MakeHuman の UV で CC0 の肌写真を引き、独自の配置に焼き直す。"""
import os, numpy as np, scipy.sparse as sp
from functools import lru_cache
from PIL import Image
import mh, geo
from core import Part
from human import BI, masktex
from prev import normals, tri
import paint as PT

ASSET = os.environ.get('MH_CC0', '/tmp/basou_work/cc0/mh')
def vuv(fv, fu, n):
    u = np.zeros((n, 2)); u[fv.ravel()] = mh.base()['vt'][fu.ravel()]; return u
def samp(tex, uv): t = masktex(tex); x = np.clip((uv * 1024).astype(int), 0, 1023); return t[1023 - x[:, 1], x[:, 0]]

# ---- mhclo（基準メッシュの頂点3つに貼り付いた形）: 体格・表情・骨の重みがそのまま伝わる
@lru_cache(None)
def _clo(path):
    d = os.path.join(ASSET, path); fn = [f for f in os.listdir(d) if f.endswith('.mhclo')][0]; sc = {}; I, W, O = [], [], []; on = False; obj = None
    for l in open(os.path.join(d, fn), encoding='utf-8', errors='replace'):
        p = l.split()
        if not p or l[0] == '#': continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): sc[p[0][0]] = (int(p[1]), int(p[2]), float(p[3])); continue
        if p[0] == 'obj_file': obj = p[1]; continue
        if p[0] == 'verts': on = True; continue
        if on:
            try: q = [float(x) for x in p]
            except ValueError: on = False; continue
            if len(q) == 1: I.append([int(q[0])] * 3); W.append([1, 0, 0]); O.append([0, 0, 0])
            elif len(q) >= 9: I.append([int(x) for x in q[:3]]); W.append(q[3:6]); O.append(q[6:9])
    v, vt, f, fu = [], [], [], []
    for l in open(os.path.join(d, obj)):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('f '):
            a = [t.split('/') for t in l.split()[1:]]; i = [int(t[0]) - 1 for t in a]; j = [int(t[1]) - 1 if len(t) > 1 and t[1] else 0 for t in a]
            for k in range(2, len(i), 2): q = [0, k - 1, k, min(k + 1, len(i) - 1)]; f.append([i[x] for x in q]); fu.append([j[x] for x in q])
    return np.array(I), np.array(W), np.array(O), sc, np.array(vt or [[0, 0]]), np.array(f), np.array(fu)

class Clo:
    def __init__(s, path, H):
        I, W, O, sc, s.vt, s.f, s.fu = _clo(path); k = np.array([abs(H.V[sc[a][0], i] - H.V[sc[a][1], i]) / sc[a][2] if a in sc else None for i, a in enumerate('xyz')], object); kx = [x for x in k if x is not None]; k = np.array([np.mean(kx) if x is None else x for x in k], float); w = W[:, :, None]
        s.V = (H.V[I] * w).sum(1) + O * k; q = np.clip((H.W[I] * w).sum(1), 0, None); s.W = q / (q.sum(1, keepdims=True) + 1e-9); s.mo = {n: (d[I] * w).sum(1) for n, d in H.morphs.items()}; s.Pb = (H.Pb[I] * w).sum(1)
    def corners(s): return s.vt[s.fu]

@lru_cache(4)
def png(path): return np.asarray(Image.open(os.path.join(ASSET, path)).convert('RGBA'), np.float32) / 255
def look(path, uv):
    """png を UV で双一次参照"""
    from scipy.ndimage import map_coordinates as mc
    a = png(path); h, w = a.shape[:2]; c = [(1 - uv[:, 1]) * h - .5, uv[:, 0] * w - .5]; return np.stack([mc(a[..., i], c, order=1, mode='nearest') for i in range(4)], 1)

def cornerpart(name, V, f, W, cuv, paint, lod, extra=None, lab=None, **kw):
    """面の角ごとの UV（と追加の角属性）で継ぎ目を決めて Part を作る"""
    q = [np.round(cuv.reshape(-1, 2), 6)] + [np.round(np.asarray(e, float).reshape(len(f) * 4, -1), 5) for e in (extra or {}).values()]; lb = np.zeros(len(f), int) if lab is None else lab; q.append(np.repeat(lb, 4)[:, None] * 1.)
    _, k = np.unique(np.concatenate(q, 1), axis=0, return_inverse=True); k = k.reshape(-1, 4); st = {}
    def uvf(f2, src, V_, at): o = np.zeros((len(src), 2)); o[f2.ravel()] = cuv.reshape(-1, 2); l = np.zeros(len(src), int); l[f2.ravel()] = np.repeat(lb, 4); return o, l
    p = Part(name, V, f, W, paint, lod, key=k, uv=uvf, **kw)
    for n, e in (extra or {}).items(): a = np.zeros(len(p.V)); a[p.f.ravel()] = np.asarray(e, float).reshape(-1); p.at[n] = a; p.hat[n] = p.M2 @ a
    return p
def addmh(p, f, fu):
    """部品 p（元の面 f, MH の UV 面 fu と同じ順）に写真参照用の座標を付ける。UV の切れ目は p 側の切れ目に含まれている必要はない（境目は写真側で連続）"""
    vt = mh.base()['vt'][fu].reshape(-1, 2)
    for i, n in enumerate(('mhu', 'mhv')): a = np.zeros(len(p.V)); a[p.f.ravel()] = vt[:, i]; p.at[n] = a; p.hat[n] = p.M2 @ a
    return p

_hu = {}
def head_uv(f, Pb):
    """基準形状をならして球面展開。全員共通の配置"""
    k = len(f)
    if k in _hu: return _hu[k]
    n = len(Pb); v = Pb.copy(); A = geo.lap(n, f); b = np.unique(geo.boundary(f)); inside = np.ones(n, bool); inside[b] = 0
    for l in geo.loops(f)[1:]:   # 目・口の穴は小さく畳む（折れ防止）
        q = v[l]; ce = q.mean(0); v[l] = ce + (q - ce) * ([.8, .25, .3] if abs(ce[0]) < .1 else [.6, .3, .3])
    for _ in range(70): v[inside] += ((A @ v - v) * .6)[inside]
    c = np.array([0, 7.0, .35]); d = v - c; r = np.hypot(d[:, 0], d[:, 2]); th = np.arctan2(d[:, 0], d[:, 2]); ph = np.arctan2(d[:, 1], r); top = int(np.argmax(ph))
    g = np.linspace(-np.pi, np.pi, 721); w = 1 - .72 * PT.ss(np.radians(105), np.radians(135), np.abs(g)); cu = np.r_[0, np.cumsum((w[1:] + w[:-1]) / 2)] * (g[1] - g[0]); cu = cu - cu[360]
    gp = np.linspace(-np.pi / 2, np.pi / 2, 361); wp = np.where(gp > 0, 1 - .72 * PT.ss(.62, .95, gp), 1 - .5 * PT.ss(.7, 1., -gp)); cp = np.cumsum(wp); cp = (cp - cp[180]) * (gp[1] - gp[0])
    ot = f != top; tf = np.where(ot, th[f], np.nan); wrap = np.nanmax(tf, 1) - np.nanmin(tf, 1) > np.pi; key = np.zeros(f.shape, int); key[wrap] = (np.nan_to_num(tf[wrap]) < 0) * 1; at = np.where(~ot); key[at] = 2 + np.arange(len(at[0]))   # 背面の継ぎ目: 負側をコピー(+2π)。頭頂の点は面ごとに分ける
    f2, src = geo.unweld(f, key); kk = np.zeros(len(src), int); kk[f2.ravel()] = key.ravel(); T = th[src] + 2 * np.pi * (kk == 1)
    for i, j in zip(*at): q = np.delete(f2[i], j); T[f2[i, j]] = T[q].mean()
    gx = np.interp(T, g, cu); over = T > np.pi; gx[over] = cu[-1] + (T[over] - np.pi) * w[-1]; uv = np.stack([gx, np.interp(ph[src], gp, cp) * 1.42], 1); P0 = Pb[src]
    for sd in (-1, 1):   # 耳は細かいので広げる
        e = (P0[:, 0] * sd > .80) & (P0[:, 1] > 6.5) & (P0[:, 1] < 7.4); ce = uv[e].mean(0); q = (uv - ce) / [.62, .80]; r_ = np.hypot(q[:, 0], q[:, 1]); m = r_ < 1; gk = np.maximum(r_, 1e-4) ** -.42; uv[m] = ce + (uv[m] - ce) * gk[m, None]
    uv = uv * .085
    bnd = np.zeros(len(src), bool); bnd[np.unique(geo.boundary(f2))] = True; uv, bad = geo.unfold(uv, f2, it=80, fix=bnd); print('head uv folds', bad)
    _hu[k] = (f2, uv); return _hu[k]

def presub(H, chest=5.05):
    """頭＋胸元を溶接したまま1段細分割。戻り: V,f,W,属性,モーフ と、角ごとの (配置UV, 写真UV, 島番号)"""
    fh, uh = H.island('head'); ft, ut = H.island('torso'); c = H.Pb[ft].mean(1); m = (c[:, 1] > chest) & (np.abs(c[:, 0]) < 1.25); ft, ut = ft[m], ut[m]; f, u = np.concatenate([fh, ft]), np.concatenate([uh, ut]); lab = np.r_[np.zeros(len(fh), int), np.ones(len(ft), int)]
    n = len(H.V); vt = mh.base()['vt']; a = vuv(fh, uh, n); lips = samp('lips', a); lips[np.setdiff1d(np.arange(n), fh)] = 0; lid = upperlid(H)
    g, used, (V, W, Pb, li, ld) = geo.compact(f, H.V, H.W, H.Pb, lips, lid); mo = {k: d[used] for k, d in H.morphs.items()}; Mc, f1 = geo.subdiv(len(V), g, True); Ml, _ = geo.subdiv(len(V), g, False)
    fa, _, (Pa,) = geo.compact(fh, H.Pb); hf, huv = head_uv(fa, Pa); q, _, _ = geo.compact(ft, H.V); cu = geo.lscm(V[np.unique(g[lab == 1])], geo.compact(g[lab == 1], V)[0])[0] * .17; cc = np.concatenate([huv[hf], cu[geo.compact(g[lab == 1], V)[0]]]); cm = vt[u]
    def cs(c):   # 角ごとの値を細分割後の角へ
        a, b, d, e = c[:, 0], c[:, 1], c[:, 2], c[:, 3]; ce = (a + b + d + e) / 4; co = [a, b, d, e]; return np.concatenate([np.stack([co[i], (co[i] + co[(i + 1) % 4]) / 2, ce, (co[i - 1] + co[i]) / 2], 1) for i in range(4)])
    return dict(V=Mc @ V, W=Ml @ W, Pb=Mc @ Pb, lips=Ml @ li, lid=Ml @ ld, mo={k: Mc @ d for k, d in mo.items()}, f=f1, cuv=cs(cc), cmh=cs(cm), lab=np.tile(lab, 4))

def head(H, S, lod, chest=5.05):
    """近景の頭（写真肌）。[head, mouth]"""
    B = presub(H, chest); Pb = B['Pb']; f = B['f']; s = S['scalp'](Pb) if S.get('scalp') is not None else np.zeros(len(Pb)) - 1
    if S.get('hat'): f_ = ~((Pb[f][..., 1] > S['hat']).all(1)); f = f[f_]   # 帽子の下は省く
    else: f_ = np.ones(len(f), bool)
    x, y = np.abs(Pb[:, 0]), Pb[:, 1]; fr = Pb[:, 2] > .8; imp = .55 + 2.6 * PT.ss(.42, .15, np.hypot(x - .33, (y - 7.27) * 1.5)) * fr + 2.2 * PT.ss(.42, .2, np.hypot(x, y - 6.62)) * fr + 1.6 * PT.ss(.3, .12, np.hypot(x, y - 6.95)) * fr + .5 * PT.ss(.75, .55, np.hypot(x * .8, y - 6.95)) * fr; imp *= 1 - .45 * PT.ss(.0, .2, s); imp *= 1 - .5 * PT.ss(6.0, 5.6, y)
    p = cornerpart('head', B['V'], f, B['W'], B['cuv'][f_], PT.skin, lod, extra=dict(mhu=B['cmh'][f_][..., 0], mhv=B['cmh'][f_][..., 1]), lab=B['lab'][f_], cc=True, attr=dict(Pb=Pb, lips=B['lips'], lid=B['lid']), morphs=B['mo'], density=1., imp=imp)
    fm, um = H.island('mouth'); q = Part('mouth', H.V, fm, H.W, PT.oral, (300, 0), attr=dict(Pb=H.Pb), morphs=H.morphs, density=.05, lod0only=True); return [p, q]

def upperlid(H):
    """まぶた縁の頂点: 眼球表面に近い皮膚頂点"""
    from scipy.spatial import cKDTree
    e = np.unique(np.concatenate([H.group('helper-l-eye'), H.group('helper-r-eye')])); Pb = H.Pb; out = np.zeros(len(Pb))
    f, _ = H.island('head'); u = np.unique(f); T = cKDTree(Pb[e]); d, i = T.query(Pb[u]); up = PT.ss(7.27, 7.32, Pb[u, 1]) * .9 + .22; c = Clo('sys/eyelashes/eyelashes01', H); q = c.Pb[c.f]; m = cKDTree(np.concatenate([q.reshape(-1, 3), ((q + np.roll(q, 1, 1)) / 2).reshape(-1, 3), q.mean(1)])).query(Pb[u])[0]; mg = PT.ss(.040, .010, m)   # まつげの根元=まぶたの縁。折り込まれた面は .1 倍に落とす
    out[u] = PT.ss(.045, .012, d) * up * (.10 + .90 * mg) * (Pb[u, 2] > 1.0); return out

def hands(H, S, lod, wrist=0.0):
    f, u = H.island('handL', 'handR'); n = len(H.Pb); a = samp('fingernails', vuv(f, u, n)); a[np.setdiff1d(np.arange(n), f)] = 0
    kn = np.zeros(n)
    for s in 'lr':
        for g in ('index', 'middle', 'ring', 'pinky'):
            for k in ('01', '02', '03'): kn = np.maximum(kn, np.exp(-((np.linalg.norm(H.V - H.J[f'{g}_{k}_{s}'], axis=1) / .012) ** 2)))
    c = H.Pb[f].mean(1); L = H.J
    def key(V, ff, at):   # 手の甲/手のひら・左右で分ける
        N = normals(V, tri(ff)); fc = V[ff].mean(1); k = np.zeros(len(ff), int)
        for i, s in enumerate('lr'):
            m = (fc[:, 0] > 0) == (s == 'l'); a_ = L[f'index_01_{s}'] - L[f'pinky_01_{s}']; b_ = L[f'middle_02_{s}'] - L[f'hand_{s}']; nn = np.cross(a_, b_); nn *= 1 if s == 'r' else -1; nn /= np.linalg.norm(nn); fn = N[ff].mean(1); k[m] = i * 2 + ((fn[m] @ nn) > 0)
        H._hk = k; return k
    p = Part('hands', H.V, f, H.W, PT.skin, lod, key=key, uv=hand_uv(H), cc=True, attr=dict(Pb=H.Pb * 0, nail=a, kn=kn), density=S.get('handdens', .42)); return addmh(p, f, u)

def hand_uv(H):
    def uv(f2, src, V, at):
        k = V[src]; out = np.zeros((len(src), 2)); lab = np.zeros(len(src), int); lab[f2.ravel()] = np.repeat(H._hk, 4)
        for i, s in enumerate('lr'):
            a_ = H.J[f'index_01_{s}'] - H.J[f'pinky_01_{s}']; b_ = H.J[f'middle_02_{s}'] - H.J[f'hand_{s}']; b_ /= np.linalg.norm(b_); a_ -= b_ * (a_ @ b_); a_ /= np.linalg.norm(a_); q = k - H.J[f'hand_{s}']
            u0 = np.stack([q @ a_, q @ b_], 1); u1 = u0.copy()   # 指どうしが重なって写らないよう、指ごとに付け根で扇に開く
            for g, dg in (('index', -13), ('middle', -3), ('ring', 6), ('pinky', 16)):
                w = PT.ss(.30, .85, H.W[src][:, [BI[f'{g}_0{j}_{s}'] for j in (1, 2, 3)]].sum(1))[:, None]; c = H.J[f'{g}_01_{s}'] - H.J[f'hand_{s}']; c = np.array([c @ a_, c @ b_]); r = np.radians(dg); d = u0 - c; u1 = u1 + w * (c + np.stack([d[:, 0] * np.cos(r) - d[:, 1] * np.sin(r), d[:, 0] * np.sin(r) + d[:, 1] * np.cos(r)], 1) - u0)
            for back in (0, 1): m = lab == i * 2 + back; out[m] = (u1 * [(1 if back else -1) * (1 if s == 'l' else -1), 1])[m]   # 左右とも同じ巻き方向にそろえる（arap は全体で向きを1つに決めるため）
        return out, lab
    return uv

# ---- 眼: 白目の球＋奥まった虹彩。頂点法線は角膜のふくらみ（反射用）、法線マップは虹彩のくぼみ（拡散用）
IRIS = .485
def eyes(H, S, lod=(560, 0), far=False):
    V, F, N, UV, o = [], [], [], [], 0; nu = 12 if far else 28; ai = np.arcsin(IRIS)
    for g in ('helper-l-eye', 'helper-r-eye'):
        q = H.V[np.unique(H.group(g))]; A = np.c_[2 * q, np.ones(len(q))]; s = np.linalg.lstsq(A, (q * q).sum(1), rcond=None)[0]; c = s[:3]; R = np.sqrt(s[3] + c @ c) * 1.004; sx = np.sign(c[0]); yaw = -sx * .045; ax = np.array([np.sin(yaw), -.02, np.cos(yaw)]); ax /= np.linalg.norm(ax); ex = np.cross([0, 1, 0], ax); ex /= np.linalg.norm(ex); ey = np.cross(ax, ex)
        if far: pr = [(0, .90, 0), (IRIS * .5, .895, .5), (IRIS, np.cos(ai), 1)] + [(np.sin(a), np.cos(a), a / ai) for a in np.radians([48, 72, 98])]
        else: pr = [(0, .800, 0), (IRIS * .20, .800, .20), (IRIS * .36, .803, .36), (IRIS * .38, .812, .39), (IRIS * .62, .822, .62), (IRIS * .86, .838, .86), (IRIS * .97, .858, .97), (IRIS * 1.03, np.cos(np.arcsin(IRIS * 1.03)) + .004, 1.04)] + [(np.sin(a), np.cos(a), a / ai) for a in np.radians([35, 43, 53, 65, 80, 98])]
        th = np.linspace(0, 2 * np.pi, nu, endpoint=False); v, n_, uv = [], [], []
        for r, z, t in pr:
            for a in th:
                d = np.cos(a) * ex + np.sin(a) * ey; v.append(c + R * (r * d + z * ax)); k = min(r / .66, .9) if t < 1.1 else r; k = k if t < .99 or t > 1.1 else (k * .5 + r * .5); n_.append(d * k + ax * (np.sqrt(max(0, 1 - k * k)) if t < 1.1 else z)); uv.append([t * np.cos(a), t * np.sin(a)])
        m = len(pr); f = [[j * nu + i, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu, j * nu + (i + 1) % nu] for j in range(m - 1) for i in range(nu)]; f = np.array(f) + o; V += v; N += n_; UV += uv; F.append(f); o += len(v)
    V, N, UV, F = np.array(V), np.array(N), np.array(UV), np.concatenate(F); W = np.zeros((len(V), len(BI))); W[:, BI['head']] = 1; t = tri(F[:1]); q = np.cross(V[F[-1][1]] - V[F[-1][0]], V[F[-1][2]] - V[F[-1][0]])
    if q @ N[F[-1][0]] < 0: F = F[:, ::-1]
    p = Part('eyes', V, F, W, PT.eye, lod, uv=UV * .5, sub=False, density=.011 * S.get('eyedens', 1), lab=np.zeros(len(V), int)); p.N = (N / np.linalg.norm(N, axis=1, keepdims=True))[p.src]; p.hN = p.N; p.wnrm = .2; return p

def _rows(c, fi):
    """帯（格子）の頂点を根元の列から順に並べる → [行][列] の頂点番号"""
    f = c.f[fi]; nb = {}
    for q in f:
        for i in range(4): a, b = int(q[i]), int(q[(i + 1) % 4]); nb.setdefault(a, set()).add(b); nb.setdefault(b, set()).add(a)
    u, k = np.unique(f, return_counts=True); cor = set(u[k == 1].tolist()); l = geo.loops(geo.compact(f)[0])[0]; uu = np.unique(f); l = [int(uu[i]) for i in l]; st = next(i for i, x in enumerate(l) if x in cor); l = l[st:] + l[:st]; ix = [i for i, x in enumerate(l) if x in cor] + [len(l)]; l = l + l[:1]; side = [l[ix[i]:ix[i + 1] + 1] for i in range(4)]; side.sort(key=len); return nb, side[2:]
def lashes(H, S, nu=46, nl=24, lod=None):
    """まつげ1本ずつを細い三角の棘で作る（透過を使わないのでちらつかない）。まぶたと一緒に動く"""
    c = Clo('sys/eyelashes/eyelashes01', H); nc, lab = geo.components(len(c.V), c.f); r = np.random.default_rng(S.get('seed', 1)); V, F, UV, W, mo, o = [], [], [], [], {k: [] for k in c.mo}, 0; L0 = S.get('lashlen', .62); wd = S.get('lashw', .00020)
    ey = [H.V[np.unique(H.group(g))].mean(0) for g in ('helper-l-eye', 'helper-r-eye')]
    for i in range(nc):
        fi = np.where(lab[c.f[:, 0]] == i)[0]; nb, sd = _rows(c, fi); v = c.V[lab == i]; ce = ey[0] if v[:, 0].mean() > 0 else ey[1]; up = v[:, 1].mean() >= max(c.V[lab == q, 1].mean() for q in range(nc) if (c.V[lab == q, 0].mean() > 0) == (v[:, 0].mean() > 0)) - 1e-9; sd.sort(key=lambda l: np.linalg.norm(c.V[l] - ce, axis=1).mean()); rows = [sd[0]]; seen = set(sd[0])
        for _ in range(4):
            nx = [next((b for b in nb[a] if b not in seen), a) for a in rows[-1]]; rows.append(nx); seen |= set(nx)
        G = np.array(rows); n = nu if up else nl
        if n == 0: continue
        T_ = np.array([.0, .45, 1.])
        for s in (np.arange(n) + r.uniform(-.35, .35, n) + .5) / n:
            x = np.clip(s, 0, 1) * (G.shape[1] - 1); j = min(int(x), G.shape[1] - 2); fx = x - j; ln = L0 * r.uniform(.65, 1.05) * (1 if up else .42) * (.75 + .25 * np.sin(np.pi * s)); lean = r.normal(0, .25 if up else .55)
            def ev(A): q = A[G[:, j]] * (1 - fx) + A[G[:, j + 1]] * fx; t = T_ * ln * 4; k = np.minimum(t.astype(int), 3); g = (t - k)[:, None]; return q[k] * (1 - g) + q[k + 1] * g
            p = ev(c.V); along = c.V[G[0, j + 1]] - c.V[G[0, j]]; along /= np.linalg.norm(along) + 1e-9; p = p + along * (T_ ** 1.5 * lean * .0022)[:, None]; w = wd * np.array([1, .75, 0])[:, None]; q = np.concatenate([p - along * w, p + along * w])[[0, 3, 1, 4, 2]]; V.append(q); W.append(ev(c.W)[[0, 0, 1, 1, 2]])
            for k in c.mo: mo[k].append(ev(c.mo[k])[[0, 0, 1, 1, 2]])
            F += [[o, o + 1, o + 3, o + 2], [o + 2, o + 3, o + 4, o + 4]]; UV += [[0, 0], [.001, 0], [0, .002], [.001, .002], [.0005, .004]]; o += 5
    V = np.concatenate(V); p = Part('lash', V, np.array(F), np.concatenate(W), PT.lash, lod or (99999, 0), uv=np.array(UV), sub=False, morphs={k: np.concatenate(a) for k, a in mo.items()}, density=1., lab=np.zeros(len(V), int)); p.uv = p.uvm = np.array(UV)[p.src]; p.huv = p.huvm = p.uv; p.keep = True; ce = np.where(p.V[:, :1] > 0, ey[0], ey[1]); n = p.V - ce; p.N = n / np.linalg.norm(n, axis=1, keepdims=True); p.hN = p.N; return p
def browhairs(H, S, n):
    """眉の毛を1本ずつ細い棘で立てる。塗りの眉(browf)の濃い所に植え、表情モーフについて動く"""
    f, _ = H.island('head'); c = H.Pb[f].mean(1); m = (c[:, 1] > 7.25) & (c[:, 1] < 7.85) & (np.abs(c[:, 0]) < .85) & (c[:, 2] > .7); t = tri(f[m]); P, B = H.V[t], H.Pb[t]; r = np.random.default_rng(S.get('seed', 1) + 50); ar = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); k = r.choice(len(t), n * 60, p=ar / ar.sum()); a, b = r.random((2, len(k))); q = a + b > 1; a[q], b[q] = 1 - a[q], 1 - b[q]; w = np.stack([1 - a - b, a, b], 1); bp = (B[k] * w[..., None]).sum(1); d = S['browf'](bp); ok = np.where(r.random(len(k)) < np.clip(d * 1.2 - .12, 0, 1) ** 1.4)[0]
    if len(ok) < 20: return None
    ok = ok[:n]; k, w, bp = k[ok], w[ok], bp[ok]; p = (P[k] * w[..., None]).sum(1); N = normals(H.V, tri(f))[t[k]]; N = (N * w[..., None]).sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True); mo = {q_: (d_[t[k]] * w[..., None]).sum(1) for q_, d_ in H.morphs.items()}; W = (H.W[t[k]] * w[..., None]).sum(1); x = np.abs(bp[:, 0]); s = np.sign(bp[:, 0]); e = PT.ss(.10, .30, x); g = PT.ss(.40, .62, x); D = np.stack([s * (.35 + .75 * e), 1.0 * (1 - e) + .30 * (1 - g) - .42 * g, 0 * x], 1); yc = np.array([np.median(bp[np.abs(x - q_) < .05, 1]) if (np.abs(x - q_) < .05).any() else 7.5 for q_ in x]); D[:, 1] -= np.clip((bp[:, 1] - yc) / .05, -1, 1) * .45 * (1 - .5 * (1 - e)); D += r.normal(0, .16, D.shape) * [1, 1, 0]; D -= N * (D * N).sum(1, keepdims=True); D /= np.linalg.norm(D, axis=1, keepdims=True); L = S.get('browlen', .0062) * r.uniform(.6, 1.15, len(k)) * (1 - .25 * g); sd = np.cross(D, N); sd /= np.linalg.norm(sd, axis=1, keepdims=True); wd = S.get('browhw', .00015) * r.uniform(.75, 1.25, len(k)); lf = S.get('browlift', .16) * r.uniform(.4, 1.6, len(k)); V, UV = [], []; u = r.integers(0, 40, len(k)) / 1000 + .0005
    for j, (tt, ww) in enumerate(((0., .9), (.5, .8), (1., 0.))): c_ = p + D * (L * tt)[:, None] + N * (.0001 + L * lf * tt * (1.35 - tt))[:, None] + np.array([0, -1., 0]) * (L * .12 * tt * tt)[:, None]; V += [c_ - sd * (wd * ww)[:, None], c_ + sd * (wd * ww)[:, None]] if ww else [c_]; UV += [np.stack([u, 0 * u + tt * .004], 1)] * (2 if ww else 1)
    m_ = len(k); V = np.concatenate(V); UV = np.concatenate(UV); i = np.arange(m_); F = np.concatenate([np.stack([i, i + m_, i + 3 * m_, i + 2 * m_], 1), np.stack([i + 2 * m_, i + 3 * m_, i + 4 * m_, i + 4 * m_], 1)]); o = Part('browh', V, F, np.tile(W, (5, 1)), PT.browhair, (99999, 0), uv=UV, sub=False, morphs={q_: np.tile(d_, (5, 1)) for q_, d_ in mo.items()}, density=1., lab=np.zeros(len(V), int)); o.uv = o.uvm = UV[o.src]; o.huv = o.huvm = o.uv; o.keep = True; o.N = np.tile(N, (5, 1))[o.src]; o.hN = o.N; return o
def spectacles(H, S):
    """丸眼鏡。つるは耳の付け根の上に掛かり、耳の後ろへ回る。戻り (Part, レンズ)"""
    import props as PR
    e = [H.V[np.unique(H.group('helper-%s-eye' % s))].mean(0) for s in 'lr']; f, _ = H.island('head'); hv = H.V[np.unique(f)]; r = S.get('glr', .0225); th = S.get('glth', .0009); zc = 0; L, lens = [], []; dr = S.get('gldrop', .003)
    for c in e: d = np.hypot(hv[:, 0] - c[0], hv[:, 1] - c[1] + dr); q = hv[d < r * 1.12]; zc = max(zc, q[:, 2].max() - .0015)
    PB = H.Pb; near = lambda x, y, z: int(np.argmin(((PB[:13380] - [x, y, z]) ** 2).sum(1)))
    for c in e:
        s = np.sign(c[0]); n = 32; a = np.linspace(0, 2 * np.pi, n, endpoint=False); wrap = lambda x: -.010 * np.clip((np.abs(x) - abs(c[0])) / r, -1, 1) ** 2 * (np.abs(x) > abs(c[0])) ; X = c[0] + r * np.cos(a); p = np.stack([X, c[1] - dr + r * .97 * np.sin(a), zc + .0015 + wrap(X) * .45], 1); L.append(PR.tube(p, th, 6, True)); m = p.mean(0) + [0, 0, .0012]; mid = m + (p - m) * .55 + [0, 0, .0004]; k = np.concatenate([[m], mid, p]); lens.append((k, np.array([[0, 1 + i, 1 + (i + 1) % n, 1 + (i + 1) % n] for i in range(n)] + [[1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n] for i in range(n)])))
        ea = (H.V[near(s * .732, 7.348, .467)] + H.V[near(s * .774, 7.323, .487)]) / 2 + [s * .0006, .0016, 0]; bk = H.V[near(s * .74, 7.05, .18)]; sk = H.V[near(s * .70, 7.38, .80)]; hin = np.array([c[0] + s * (r + .0035), c[1] - dr + .006, zc - .0035]); hin[0] = s * max(abs(hin[0]), abs(sk[0]) * .97)
        rim = np.array([c[0] + s * r * .985, c[1] - dr + .006, zc - .0025]); t1 = hin + (ea - hin) * .5; t1[0] = s * max(abs(t1[0]), abs(sk[0]) + .0022); path = [hin, hin + (t1 - hin) * .35 + [s * .0004, 0, 0], t1, ea + (t1 - ea) * .35 + [s * .0008, 0, 0], ea, ea + [-s * .0002, -.0035, -.009], ea + [-s * .001, -.012, -.0155], ea + [-s * .0025, -.021, -.0185]]; L.append(PR.tube(PT.curve3(path, 4), th * .9, 5)); L.append(PR.tube([rim, (rim + hin) / 2 + [0, 0, .0012], hin, hin + [0, -.0001, -.003]], th * 1.35, 6))
        pad = np.array([s * (abs(c[0]) - r * .93), c[1] - dr - .005, zc - .003]); L.append(PR.blob(pad, (.0011, .0032, .0020), nu=5, nv=3))
    x0 = abs(e[0][0]) - r * .97; y = e[0][1] - dr + .005; b = np.linspace(-1, 1, 9); L.append(PR.tube(np.stack([b * x0, y + .0045 * (1 - b * b), zc + .0015 + .0028 * (1 - b * b)], 1), th * 1.05, 8)); v, f = PR.join(L); N = None
    p = Part('glasses', v, f, PR.rigid(len(v), 'head'), PT.frame, (99999, 0), sub=False, density=.05, uv=np.stack([v[:, 0] + v[:, 2], v[:, 1]], 1)); lv, lf = PR.join(lens); return p, (lv, tri(lf))
def teeth(H, S, lod=(1300, 0), lower=True):
    sh = S.get('teeth', 'teeth_base'); c = Clo('sys/teeth/' + sh, H); V = c.V + [0, 0, S.get('teethz', -.0005)]; f, uv = c.f, c.corners(); vis = V[f][..., 2].max(1) > V[:, 2].max() - .030; f, uv = f[vis], uv[vis]; imp = 1 + 1.5 * PT.ss(V[:, 2].max() - .016, V[:, 2].max() - .004, V[:, 2])
    # 口の内側を向く面は見えないので捨て、残りへ三角形を回す。歯はわずかに太らせて歯と歯のすき間を閉じる
    N = geo.normals(V, tri(f)); c0 = np.array([0, 0, V[:, 2].max() - .034]); o = V - c0; o[:, 1] = 0; o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-9; vis = (N * o).sum(1)[f].max(1) > .05; f, uv = f[vis], uv[vis]; V = V + N * [.00045, .00010, .00012]
    return cornerpart('teeth', V, f, c.W, uv, PT.teeth, lod, sub=False, morphs={k: c.mo[k] for k in c.mo if k != 'blink'}, density=.042, imp=imp)
def tongue(H, S, lod=(220, 0)):
    c = Clo('sys/tongue/tongue01', H); return cornerpart('tongue', c.V, c.f, c.W, c.corners(), PT.tongue, lod, sub=False, morphs={k: c.mo[k] for k in c.mo if k != 'blink'}, density=.028)

def farhead(H, S, n1, n2=None):
    """遠景用: 目を塗り込んだ1枚皮の頭。服のアトラスに小さく載る"""
    fh, uh = H.island('head'); ft, ut = H.island('torso'); c = H.Pb[ft].mean(1); m = (c[:, 1] > 5.05) & (np.abs(c[:, 0]) < 1.25); f, u = np.concatenate([fh, ft[m]]), np.concatenate([uh, ut[m]]); n = len(H.V); vt = mh.base()['vt']; fa, _, (Pa,) = geo.compact(fh, H.Pb); hf, huv = head_uv(fa, Pa); q, _, (Vq,) = geo.compact(ft[m], H.V); cu = geo.lscm(Vq, q)[0] * .3
    a = vuv(fh, uh, n); lips = samp('lips', a); lips[np.setdiff1d(np.arange(n), fh)] = 0; x, y, z = np.abs(H.Pb[:, 0]), H.Pb[:, 1], H.Pb[:, 2]; imp = 1 + .8 * PT.ss(.5, .2, np.hypot(x, y - 6.95)) * (z > .8)
    p = cornerpart('farhead', H.V, f, H.W, np.concatenate([huv[hf], cu[q]]), PT.skin, (n1, n1, n2 or n1 // 4), extra=dict(mhu=vt[u][..., 0], mhv=vt[u][..., 1]), lab=np.r_[np.zeros(len(fh), int), np.ones(m.sum(), int)], cc=True, attr=dict(Pb=H.Pb, lips=lips, lid=upperlid(H)), density=S.get('fardens', .26), imp=imp); e = eyes(H, S, (40, 40, 0), far=True); e.density = .003
    for r in (p, e): r.far = True
    return [p, e]

def browmap(H, S):
    """眉の写真素材を、頭の基準座標(Pb)から引けるようにする"""
    from scipy.spatial import cKDTree
    k = S.get('browid', 1); d = f'sys/eyebrows/eyebrow{k:03d}'; c = Clo(d, H); P = c.Pb[c.f]; U = c.corners(); g = (np.arange(22) + .5) / 22; a, b = [q.ravel()[:, None, None] for q in np.meshgrid(g, g)]; bl = lambda Q: ((Q[:, 0] * (1 - a) + Q[:, 1] * a) * (1 - b) + (Q[:, 3] * (1 - a) + Q[:, 2] * a) * b).reshape(-1, Q.shape[2])
    p, u = bl(P), bl(U); T = cKDTree(p); path = f'{d}/eyebrow{k:03d}.png'
    def f(b_):
        out = np.zeros(len(b_)); m = np.where((b_[:, 1] > p[:, 1].min() - .1) & (b_[:, 1] < p[:, 1].max() + .1) & (np.abs(b_[:, 0]) < np.abs(p[:, 0]).max() + .05) & (b_[:, 2] > .5))[0]
        if len(m) == 0: return out
        dd, i = T.query(b_[m], k=4); w = 1 / (dd + 1e-5) ** 2; q = (u[i] * w[..., None]).sum(1) / w.sum(1)[:, None]; al = look(path, q)[:, 3]; xm = np.abs(p[:, 0]).max(); ax = np.abs(b_[m, 0]) + .03 * PT.noise(b_[m], 30, 4); out[m] = al * PT.ss(.03, .012, dd[:, 0]) * PT.ss(xm - .015, xm - .15, ax); return out
    return f

def headset(H, S, hero=False, glasses=False):
    """近景の頭ひとそろい（grp='head'）＋遠景用。戻り (parts, lens)"""
    S['browf'] = browmap(H, S); n = S.get('headtri', 8500 if hero else 4900); ps = head(H, S, (n, 0)); ps += [eyes(H, S, (760 if hero else 320, 0)), teeth(H, S, (1900 if hero else 1150, 0)), tongue(H, S, (160 if hero else 80, 0))]
    if S.get('lashk', .5) > 0: ps.append(lashes(H, S, *((52, 26) if hero else (30, 0))))
    bh = browhairs(H, S, S.get('browct', 250 if hero else 90))
    if bh is not None: ps.append(bh)
    lens = None
    if glasses: g, lens = spectacles(H, S); ps.append(g)
    for p in ps: p.grp = 'head'
    return ps + farhead(H, S, 640 if hero else 460), lens
