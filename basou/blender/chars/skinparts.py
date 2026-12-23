"""頭・手・眼・歯のパーツ化"""
import numpy as np, scipy.sparse as sp
import mh, geo
from core import Part
from human import BI, masktex
import paint as PT

def vuv(fv, fu, n):
    u = np.zeros((n, 2)); u[fv.ravel()] = mh.base()['vt'][fu.ravel()]; return u
def samp(tex, uv): t = masktex(tex); x = np.clip((uv * 1024).astype(int), 0, 1023); return t[1023 - x[:, 1], x[:, 0]]

_hu = {}
def head_uv(f, Pb):
    """基準形状をならして球面展開。全員共通の配置"""
    k = len(f)
    if k in _hu: return _hu[k]
    n = len(Pb); v = Pb.copy(); A = geo.lap(n, f); b = np.unique(geo.boundary(f)); inside = np.ones(n, bool); inside[b] = 0
    for l in geo.loops(f)[1:]:   # 目・口の穴は小さく畳む（折れ防止）
        q = v[l]; ce = q.mean(0); v[l] = ce + (q - ce) * ([.8, .25, .3] if abs(ce[0]) < .1 else [.6, .3, .3])
    for _ in range(70): v[inside] += ((A @ v - v) * .6)[inside]
    c = np.array([0, 7.0, .35]); d = v - c; r = np.hypot(d[:, 0], d[:, 2]); th = np.arctan2(d[:, 0], d[:, 2]); ph = np.arctan2(d[:, 1], r)
    g = np.linspace(-np.pi, np.pi, 721); w = 1 - .8 * PT.ss(np.radians(50), np.radians(95), np.abs(g)); cu = np.cumsum(w); cu = (cu - cu[360]) * (g[1] - g[0])
    gp = np.linspace(-np.pi / 2, np.pi / 2, 361); wp = np.where(gp > 0, 1 - .75 * PT.ss(.5, .9, gp), 1 - .6 * PT.ss(.6, .9, -gp)); cp = np.cumsum(wp); cp = (cp - cp[180]) * (gp[1] - gp[0])
    key = np.zeros(f.shape, int); tf = th[f]; wrap = np.ptp(tf, axis=1) > np.pi; key[wrap] = (tf[wrap] < 0) * 1   # 背面の継ぎ目: 負側をコピー(+2π)
    f2, src = geo.unweld(f, key); kk = np.zeros(len(src), int); kk[f2.ravel()] = key.ravel(); T = th[src] + 2 * np.pi * kk; gx = np.interp(T, g, cu); over = T > np.pi; gx[over] = cu[-1] + (T[over] - np.pi) * w[-1]
    uv = np.stack([gx, np.interp(ph[src], gp, cp)], 1) * .085
    bnd = np.zeros(len(src), bool); bnd[np.unique(geo.boundary(f2))] = True; uv, bad = geo.unfold(uv, f2, fix=bnd); print('head uv folds', bad)
    _hu[k] = (key, uv); return _hu[k]

def head_uv_sub(H, fsel, ff, used):
    """頭全体の展開結果から、選んだ面のぶんだけ取り出す"""
    fh, _ = H.island('head'); fa, ua, (Pa,) = geo.compact(fh, H.Pb); key, uv = head_uv(fa, Pa); f2, src = geo.unweld(fa, key); L = {tuple(q): i for i, q in enumerate(fh.tolist())}
    ids = np.array([L[tuple(q)] for q in fsel.tolist()]); k = key[ids]; g2, s2 = geo.unweld(ff, k); out = np.zeros((len(s2), 2)); out[g2.ravel()] = uv[f2[ids].ravel()]; return k, out

def head(H, S, lod, chest=5.05):
    fh, uh = H.island('head'); ft, ut = H.island('torso'); c = H.Pb[ft].mean(1); m = (c[:, 1] > chest) & (np.abs(c[:, 0]) < 1.25); f = fh; n = len(H.Pb)
    if S.get('scalp') is not None and S.get('cullscalp', True): f = f[~(S['scalp'](H.Pb)[f] > .42).all(1)]
    a = vuv(fh, uh, n); lips = samp('lips', a); lips[np.setdiff1d(np.arange(n), fh)] = 0; lid = upperlid(H)
    used = np.unique(f); Pb = H.Pb[used]; imp = 1 + 2.2 * PT.ss(.55, .15, np.min([np.hypot(Pb[:, 0] - sx * .33, (Pb[:, 1] - 7.27) * 1.5) for sx in (-1, 1)], 0)) + 1.6 * PT.ss(.42, .2, np.hypot(Pb[:, 0], Pb[:, 1] - 6.62)) * (Pb[:, 2] > .8) + 1.0 * PT.ss(.3, .15, np.hypot(Pb[:, 0], Pb[:, 1] - 6.95)) * (Pb[:, 2] > .8); im = np.ones(n); im[used] = imp
    im[used] *= 1 - .7 * PT.ss(.7, .75, np.abs(Pb[:, 0])) * (Pb[:, 1] > 6.7)   # 耳は控えめに
    st = {}
    def key(V, ff, at): st['k'], st['uv'] = head_uv_sub(H, f, ff, used); return st['k']
    p = Part('head', H.V, f, H.W, PT.skin, lod, key=key, uv=lambda f2, src, V, at: (st['uv'], np.zeros(len(src), int)), cc=True, attr=dict(Pb=H.Pb, lips=lips, lid=lid), morphs=H.morphs, density=S.get('facedens', 1.15), imp=im)
    nb = np.zeros(len(p.V), bool); bb = np.unique(geo.boundary(p.f)); nb[bb] = p.at['Pb'][bb, 1] < 6.2; p.lock = nb
    fm, um = H.island('mouth'); q = Part('mouth', H.V, fm, H.W, PT.skin, (int(lod[0] * .035), 0), attr=dict(Pb=H.Pb, mouth=np.ones(n)), morphs=H.morphs, density=.12, lod0only=True); nk = fh[(H.Pb[fh].mean(1)[:, 1] < 6.1)]; fc = np.concatenate([ft[m], nk]); Vc = H.V.copy(); u = np.unique(nk); u = np.setdiff1d(u, np.unique(ft)); from_n = __import__('prev').normals(H.V, __import__('prev').tri(fh)); Vc[u] -= from_n[u] * (.0003 + .0030 * np.clip((H.Pb[u, 1] - 5.75) / .3, 0, 1))[:, None]
    c_ = Part('chest', Vc, fc, H.W, PT.skin, (int(lod[0] * .11), int(lod[1] * .10)), cc=True, attr=dict(Pb=H.Pb), density=.3 * S.get('chestdens', 1)); return [p, q, c_]

def upperlid(H):
    """まぶた縁の頂点: 眼球表面に近い皮膚頂点"""
    from scipy.spatial import cKDTree
    e = np.unique(np.concatenate([H.group('helper-l-eye'), H.group('helper-r-eye')])); Pb = H.Pb; out = np.zeros(len(Pb))
    f, _ = H.island('head'); u = np.unique(f); T = cKDTree(Pb[e]); d, i = T.query(Pb[u]); up = PT.ss(7.27, 7.32, Pb[u, 1]) * .9 + .22; out[u] = PT.ss(.045, .012, d) * up * (Pb[u, 2] > 1.0); return out

def hands(H, S, lod, wrist=0.0):
    f, u = H.island('handL', 'handR'); n = len(H.Pb); a = samp('fingernails', vuv(f, u, n)); a[np.setdiff1d(np.arange(n), f)] = 0
    kn = np.zeros(n)
    for s in 'lr':
        for g in ('index', 'middle', 'ring', 'pinky'):
            for k in ('01', '02', '03'): kn = np.maximum(kn, np.exp(-((np.linalg.norm(H.V - H.J[f'{g}_{k}_{s}'], axis=1) / .012) ** 2)))
    c = H.Pb[f].mean(1); L = H.J
    def key(V, ff, at):   # 手の甲/手のひら・左右で分ける
        from prev import normals, tri
        N = normals(V, tri(ff)); fc = V[ff].mean(1); k = np.zeros(len(ff), int)
        for i, s in enumerate('lr'):
            m = (fc[:, 0] > 0) == (s == 'l'); a_ = L[f'index_01_{s}'] - L[f'pinky_01_{s}']; b_ = L[f'middle_02_{s}'] - L[f'hand_{s}']; nn = np.cross(a_, b_); nn *= 1 if s == 'r' else -1; nn /= np.linalg.norm(nn); fn = N[ff].mean(1); k[m] = i * 2 + ((fn[m] @ nn) > 0)
        H._hk = k; return k
    return Part('hands', H.V, f, H.W, PT.skin, lod, key=key, uv=hand_uv(H), cc=True, attr=dict(Pb=H.Pb * 0, nail=a, kn=kn), density=S.get('handdens', .42))

def hand_uv(H):
    def uv(f2, src, V, at):
        k = V[src]; out = np.zeros((len(src), 2)); lab = np.zeros(len(src), int); lab[f2.ravel()] = np.repeat(H._hk, 4)
        for i, s in enumerate('lr'):
            a_ = H.J[f'index_01_{s}'] - H.J[f'pinky_01_{s}']; b_ = H.J[f'middle_02_{s}'] - H.J[f'hand_{s}']; b_ /= np.linalg.norm(b_); a_ -= b_ * (a_ @ b_); a_ /= np.linalg.norm(a_); q = k - H.J[f'hand_{s}']
            for back in (0, 1): m = lab == i * 2 + back; out[m] = np.stack([q @ a_ * (1 if back else -1), q @ b_], 1)[m]
        return out, lab
    return uv

def eyes(H, S, lod=(120, 0)):
    out = []; f = []; uv = np.zeros((len(H.Pb), 2)); W = H.W.copy()
    for g in ('helper-l-eye', 'helper-r-eye'):
        q = H.group(g); u = np.unique(q); c = H.Pb[u].mean(0); q = q[H.Pb[q].mean(1)[:, 2] > c[2] + .02]; f.append(q); uv[u] = (H.Pb[u] - c)[:, :2] / .062   # 虹彩半径
        # 正面極の視線: わずかに内向き
        uv[u, 0] += np.sign(c[0]) * .10
    W[:] = 0; W[:, BI['head']] = 1; V = H.V.copy()
    p = Part('eyes', V, np.concatenate(f), W, PT.eye, lod, uv=uv, cc=True, attr={}, density=.0085 * S.get('eyedens', 1)); p.lab[:] = 0; return p

def teeth(H, S, lod=(120, 0), lower=True):
    f = H.group('helper-upper-teeth'); f = np.concatenate([f, H.group('helper-lower-teeth')]) if lower else f; return Part('teeth', H.V, f, H.W, PT.teeth, lod, morphs=dict(jaw=H.morphs['jaw'], surprise=H.morphs['surprise'], smile=H.morphs['smile'], angry=H.morphs['angry']), density=.25)
