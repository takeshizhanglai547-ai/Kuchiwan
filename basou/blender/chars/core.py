"""パーツ → LOD・アトラス・ベイク → GLB。"""
import io, json, struct, numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree
import geo
from human import BONES, PAR, BI
from prev import uvras, normals, tri

class Part:
    """f は溶接済み四角形。key(面×4) か uv で切れ目を与える。hi=細分割後の頂点位置（無ければ細分割そのまま）"""
    def __init__(s, name, V, f, W, paint, lod=(400, 80), key=None, uv=None, lab=None, hi=None, sub=True, cc=False, attr=None, morphs=None, density=1., imp=None, wnrm=1.0, flat=False, up=None, lod0only=False, trans=False):
        f = np.asarray(f); s.name, s.paint, s.lod, s.density, s.wnrm, s.lod0only, s.trans = name, paint, lod, density, wnrm, lod0only, trans
        f, used, (V, W) = geo.compact(f, np.asarray(V, float), np.asarray(W, float)); at = {k: np.asarray(a)[used] for k, a in (attr or {}).items()}; mo = {k: a[used] for k, a in (morphs or {}).items()}; n = len(V)
        if uv is not None and not callable(uv) and np.ndim(uv) == 2 and len(uv) != n: uv = uv[used]
        if imp is not None: imp = np.asarray(imp)[used]
        if up is not None: up = np.asarray(up)[used]
        if key is None: key = np.zeros(f.shape, int)
        elif callable(key): key = key(V, f, at)
        if np.ndim(key) == 1: key = np.repeat(np.asarray(key)[:, None], 4, 1)
        if sub: M, hf = geo.subdiv(n, f, cc)
        else:
            import scipy.sparse as sp; M, hf = sp.identity(n, format='csr'), f
        s.M, s.hfw = M, hf; H = M @ V if hi is None else hi; s.hiw = H; s.hnw = normals(H, tri(hf))
        f2, src = geo.unweld(f, key); s.f, s.src = f2, src
        if sub: M2, hf2 = geo.subdiv(len(src), f2, False)
        else: M2, hf2 = __import__('scipy.sparse', fromlist=['x']).identity(len(src), format='csr'), f2
        if sub:
            Ml = M if not cc else geo.subdiv(n, f, False)[0]; R = np.random.default_rng(0).random((n, 3)); _, mp = cKDTree(Ml @ R).query(M2 @ R[src])
        else: mp = src
        s.hf, s.mp = hf2, mp
        if callable(uv): s.uv, s.lab = uv(f2, src, V, at)
        elif uv is not None: s.uv, s.lab = np.asarray(uv)[src], (np.zeros(len(src), int) if lab is None else lab[src])
        else: s.uv, s.lab = geo.lscm(V[src], f2, None if up is None else up[src])
        s.V = H[:n][src] if hi is not None or cc else V[src]
        s.N = s.hnw[:n][src] if not flat else None
        s.W = W[src]; s.at = {k: a[src] for k, a in at.items()}; s.mo = {k: a[src] for k, a in mo.items()}; s.imp = np.ones(len(src)) if imp is None else imp[src]
        s.hV, s.hN = H[mp], s.hnw[mp]; s.huv = M2 @ s.uv; s.hat = {k: np.arctan2(M2 @ np.sin(a), M2 @ np.cos(a)) if k in ('ang', 'th') else M2 @ a for k, a in s.at.items()}; s.M2 = M2; s.t = tri(f2); s.ht = tri(hf2); s.uvm = s.uv.copy(); s.huvm = s.huv.copy()

def occl(parts):
    """全部品をまとめた遮蔽。p.hao に入れる。noocc の部品（縁取りなど薄い物）は影を落とさない"""
    oc = [p for p in parts if not p.trans and not getattr(p, 'noocc', False)]; V = np.concatenate([p.hV for p in oc]); N = np.concatenate([p.hN for p in oc]); o = 0; T = []
    for p in oc: T.append(p.ht + o); o += len(p.hV)
    ex = [p for p in parts if not p.trans and getattr(p, 'noocc', False)]
    a = geo.ao(np.concatenate([V] + [p.hV + p.hN * .003 for p in ex]), np.concatenate([N] + [p.hN for p in ex]), np.concatenate(T)); o = 0
    for p in oc + ex: p.hao = a[o:o + len(p.hV)]; o += len(p.hV)
    for p in ex: p.hao = .62 + .38 * p.hao
    for p in parts:
        if p.trans: p.hao = np.ones(len(p.hV))
def cull(parts, keep=2, th=.03, only=None):
    """完全に隠れた面を消し、縁の数列を少しずつ沈めて残す（突き抜けと無駄の防止）"""
    occl(parts)
    for p in (only or parts):
        c = getattr(p, 'cull', None)
        if not c: continue
        n = len(p.V); a = p.hao; vis = a > th; q = p.ht[vis[p.ht].any(1)]; hv = np.zeros(len(a), bool); hv[q.ravel()] = True; E = np.zeros(n); E[:] = hv[:n]
        if hv.any(): E = np.maximum(E, (np.asarray(abs(p.M2[np.where(hv)[0]]).sum(0)).ravel() > 0)[:n])
        if callable(c): E = np.maximum(E, ~c(p))
        if hasattr(p, 'hide'): E = np.where(p.hide, 0, 1.)   # いつも外の布に隠れる所は光の当たり方に関係なく消す
        w = np.unique(p.src, return_inverse=True)[1]; m = np.zeros(w.max() + 1, bool); m[w[E > 0]] = True; ring = np.where(m, 0, 99); wt = w[p.t]
        keep_ = 1 if hasattr(p, 'hide') else keep
        for k in range(1, keep_ + 1):   # 見える所からの列数
            z = (ring[wt] < 99).any(1); v = np.unique(wt[z]); v = v[ring[v] == 99]; ring[v] = k
        r = ring[w]; g = r <= keep_; t = p.t[g[p.t].all(1)]; u = np.zeros(n); u[t.ravel()] = 1; hu = p.M2 @ u > .999; p.t = t; p.ht = p.ht[hu[p.ht].all(1)]; p.used = u > 0
        s_ = getattr(p, 'sink', .004) * np.clip((r - .5) / max(1, keep_ - .5), 0, 1) ** 1.2; p.V = p.V - p.N * s_[:, None]; p.hV = p.hV - p.hN * (p.M2 @ s_)[:, None]
ONTOP = ('pocket', 'mic', 'badge', 'btn', 'epau', 'belt', 'sash', 'bow', 'gear', 'pouch', 'cuff', 'rib', 'pad')
KEEP2 = ('cap', 'helm', 'hardhat', 'hat', 'brim', 'neckguard', 'visor', 'collar', 'towel', 'shoes', 'boots', 'inner', 'hood', 'ascot', 'shawl', 'socks', 'gear', 'belt', 'sash', 'pocket')   # 遠景でも消さない（消すと別人に見える・穴があく）
def lods(p):
    """段ごとの三角形数。(n0,n1) だけなら遠景 LOD2 は n1 の約1/5（小物は消す）"""
    l = tuple(p.lod); n = l[2] if len(l) > 2 else (int(l[1] * .2) if l[1] >= 60 else 0); n = max(n, int(l[1] * .34)) if p.name.startswith(KEEP2) and l[1] >= 14 else n; return (l[0],) if p.lod0only else (l[0], l[1], n)
def lodgen(parts):
    ms = []
    for p in parts:
        md = np.stack([np.linalg.norm(d, axis=1) for d in p.mo.values()], 1) if p.mo else np.zeros((len(p.V), 1))
        at = np.concatenate([p.N * p.imp[:, None], p.uv / (np.ptp(p.uv) + 1e-9), md * 40], 1); aw = [.6 * p.wnrm] * 3 + [.4, .4] + [.5] * md.shape[1]
        ms.append(dict(v=p.V, t=p.t, attr=at, aw=aw, lock=getattr(p, 'lock', np.zeros(len(p.V))), targets=lods(p)))
    for p, r in zip(parts, geo.simplify(ms)): p.lt = [r[i] if i < len(r) and lods(p)[i] > 0 else np.zeros((0, 3), int) for i in range(3)]

def layout(parts, res):
    isl = []
    for pi, p in enumerate(parts):
        for l in range(p.lab.max() + 1):
            m = (p.lab == l) & getattr(p, 'used', np.ones(len(p.V), bool))
            if not m.any(): continue
            lo = p.uv[m].min(0); isl.append((pi, l, lo, (p.uv[m].max(0) - lo) * p.density))
    s, pl = geo.pack([tuple(i[3]) for i in isl], pad=6 / res if res >= 1024 else 4 / res)
    for (pi, l, lo, wh), (x, y, rot) in zip(isl, pl):
        p = parts[pi]
        def tr(q):
            q = (q - lo) * p.density * s
            if rot: q = np.stack([q[:, 1], wh[0] * s - q[:, 0]], 1)
            return np.stack([q[:, 0] + x, 1 - (q[:, 1] + y)], 1)
        m = p.lab == l; hl = p.M2 @ (p.lab == l).astype(float) > .5
        if not hasattr(p, 'auv'): p.auv = np.zeros_like(p.uv); p.hauv = np.zeros_like(p.huv)
        p.auv[m] = tr(p.uv[m]); p.hauv[hl] = tr(p.huv[hl])
    return s

class Tex:
    """1パーツ分のテクセル配列"""
    pass

def bake(parts, res, variants, aoV=None, ss=2):
    """parts を ss 倍で描いて縮小。variants: 各パーツの paint(tx, var) に渡す設定の列。戻り dict(col=[..], nrm, orm)"""
    R = res * ss; off = 0; tu, pid, tr0 = [], [], []
    for i, p in enumerate(parts):
        p.hb = p.ht[~(p.hat['lip'][p.ht] > .02).any(1)] if 'lip' in p.hat else p.ht; tu.append(p.hauv[p.hb].reshape(-1, 6)); pid.append(np.full(len(p.hb), i)); tr0.append(off); off += len(p.hb)
    tid, bc = uvras(R, R, np.concatenate(tu)); pid = np.concatenate(pid)
    lt, lp = [], []
    for i, p in enumerate(parts):
        p.lb0 = p.lt[0][~(p.at['lip'][p.lt[0]] > .5).any(1)] if 'lip' in p.at else p.lt[0]; lt.append(p.auv[p.lb0].reshape(-1, 6)); lp.append(np.full(len(p.lb0), i))
    ltid, lbc = uvras(R, R, np.concatenate(lt)); lp = np.concatenate(lp); loff = np.cumsum([0] + [len(p.lb0) for p in parts])
    # 布の上に載る小物は、遠景では消えたり輪郭がずれたりする。下の布に黒い影を焼き付けないよう、影を落とさない扱いにする
    sm = [p for p in parts if p.name.startswith(ONTOP) and not getattr(p, 'noocc', False)]
    for p in sm: p.noocc = True
    occl(parts)
    for p in sm: p.noocc = False
    for p in parts:
        if getattr(p, 'far', False): p.hao = .74 + .26 * p.hao   # 遠景の顔・首・髪がすすけないように
        elif p.name in ('top', 'vest', 'gown', 'pants', 'inner', 'collar', 'towel', 'apron'): p.hao = .32 + .68 * p.hao   # 布の下に隠れた布を真っ黒に焼かない（わずかに覗いた時に黒い穴に見えないように）
    nv = len(variants); col = [np.zeros((R, R, 4), np.float32) for _ in range(nv)]; nrm = np.zeros((R, R, 3), np.float32); nrm[..., 2] = 1; orm = np.zeros((R, R, 3), np.float32); orm[..., 1] = .8; cov = np.zeros((R, R), bool)
    ex = {}
    for i, p in enumerate(parts):
        m = (tid >= 0) & (pid[np.maximum(tid, 0)] == i); yx = np.nonzero(m); t = p.hb[tid[m] - tr0[i]]; b = bc[m][:, :, None]
        I = lambda a: (a[t] * (b if a.ndim > 1 else b[:, :, 0])).sum(1)
        def Ia(a): q = a[t]; q = q - 2 * np.pi * np.round((q - q[:, :1]) / (2 * np.pi)); r = (q * b[:, :, 0]).sum(1); return (r + np.pi) % (2 * np.pi) - np.pi   # 角度は±πをまたいで補間しない
        x = Tex(); x.P = I(p.hV); n = I(p.hN); x.N = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9); x.uv = I(p.huvm); x.ao = I(p.hao); x.a = {k: Ia(a) if k in ('ang', 'th') else I(a) for k, a in p.hat.items()}; x.part = p; x.lab = p.lab[p.f[0, 0]] * 0 + np.rint(I((p.M2 @ p.lab))).astype(int); x.n = len(t); x.yx = yx; x.shape = (R, R)
        if getattr(p, 'edge', False):
            z = np.zeros((R, R), bool); z[yx] = True; lb_ = np.full((R, R), -1); lb_[yx] = x.lab; b0 = z & ~((lb_ == np.roll(lb_, 1, 0)) & (lb_ == np.roll(lb_, -1, 0)) & (lb_ == np.roll(lb_, 1, 1)) & (lb_ == np.roll(lb_, -1, 1))); y0, y1, x0, x1 = yx[0].min(), yx[0].max() + 1, yx[1].min(), yx[1].max() + 1; dd = np.zeros((R, R), np.float32); dd[y0:y1, x0:x1] = distance_transform_edt(~b0[y0:y1, x0:x1]); x.edpx = dd[yx]
        # 接線（テクセル差分）: dP/du, dP/dv
        T = p.hV[t]; U = p.hauv[t] * R; e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; d1, d2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det[np.abs(det) < 1e-12] = 1e-12
        x.Tu = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / det[:, None]; x.Tv = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None]; x.mm = np.sqrt(np.linalg.norm(np.cross(x.Tu, x.Tv), axis=1).mean())
        if hasattr(x, 'edpx'): x.ed = x.edpx * x.mm
        for vi, var in enumerate(variants):
            r = p.paint(x, var); c = np.clip(r['col'], 0, 1); al = r.get('alpha', None)
            col[vi][yx] = np.concatenate([c, (np.ones(x.n) if al is None else np.clip(al, 0, 1))[:, None]], 1)
            if vi: continue
            orm[yx] = np.stack([np.broadcast_to(r.get('skin', 0.), x.n), np.broadcast_to(r.get('rough', .8), x.n), np.broadcast_to(r.get('metal', 0.), x.n)], 1)
            N = x.N
            if r.get('h') is not None:
                g = np.zeros((R, R), np.float32); g[yx] = r['h']; ms = np.zeros((R, R), bool); ms[yx] = True
                def diff(ax):
                    a, b_ = np.roll(g, -1, ax), np.roll(g, 1, ax); ma, mb = np.roll(ms, -1, ax), np.roll(ms, 1, ax); a = np.where(ma, a, g); b_ = np.where(mb, b_, g); return ((a - b_) / np.maximum(ma.astype(int) + mb, 1))[yx]
                hu, hv = diff(1), diff(0); G = np.cross(x.Tu, x.Tv); G2 = (G * G).sum(1, keepdims=True) + 1e-20; du = np.cross(x.Tv, G) / G2; dv = np.cross(G, x.Tu) / G2; gr = du * hu[:, None] + dv * hv[:, None]; l = np.linalg.norm(gr, axis=1, keepdims=True); gr *= np.minimum(1, 1.6 / (l + 1e-9)); N = N - gr; N /= np.linalg.norm(N, axis=1, keepdims=True)
            # LOD0 の接空間へ
            q = ltid[yx] - loff[i]; ok = (q >= 0) & (q < len(p.lb0)); q = np.where(ok, q, 0); lt_ = p.lb0[q]; lb = np.where(ok[:, None], lbc[yx], 1 / 3)[:, :, None]; ln = (p.N[lt_] * lb).sum(1); ln /= np.linalg.norm(ln, axis=1, keepdims=True) + 1e-9
            T = p.V[lt_]; U = p.auv[lt_]; e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; d1, d2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; det = np.sign(d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1])[:, None]; tu = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * det
            tu -= ln * (tu * ln).sum(1, keepdims=True); tu /= np.linalg.norm(tu, axis=1, keepdims=True) + 1e-12; tv = (e2 * d1[:, :1] - e1 * d2[:, :1]) * det; bt = np.cross(ln, tu); bt *= np.where((bt * tv).sum(1) > 0, -1., 1.)[:, None]
            o = np.stack([(N * tu).sum(1), (N * bt).sum(1), (N * ln).sum(1)], 1); o[~ok] = [0, 0, 1]; o[:, 2] = np.maximum(o[:, 2], .15); o /= np.linalg.norm(o, axis=1, keepdims=True); nrm[yx] = o
        cov |= m
    ii = distance_transform_edt(~cov, return_distances=False, return_indices=True); far = ii[0], ii[1]
    ds = lambda a: a.reshape(res, ss, res, ss, -1).mean((1, 3))
    out = dict(col=[]); al0 = np.stack([c[..., 3] for c in col])
    for c in col:
        c = c.copy(); a = np.where(cov, c[..., 3], 1.); c = c[far]; k = ds(c[..., :3]); out['col'].append((np.dstack([k, ds(a[..., None])]) * 255 + .5).astype(np.uint8))
    n = ds(nrm[far]); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9; out['nrm'] = ((n * .5 + .5) * 255 + .5).astype(np.uint8); out['orm'] = (np.clip(ds(orm[far]), 0, 1) * 255 + .5).astype(np.uint8); return out

def ss_(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mesh(parts, lod, morphnames):
    """LODの結合メッシュ（頂点は使う分だけ）"""
    V, N, U, J, W, T, MO, off = [], [], [], [], [], [], {m: [] for m in morphnames}, 0; PI = []
    for pi, p in enumerate(parts):
        t = p.lt[lod]
        if len(t) == 0: continue
        u, inv = np.unique(t, return_inverse=True); PI.append(np.full(len(u), pi) + 100 * (p.at['lip'][u] > .02 if 'lip' in p.at else 0)); T.append(inv.reshape(-1, 3) + off); off += len(u); V.append(p.V[u] - (p.N[u] * p.inset[u][:, None] * (1 if lod or getattr(p, 'full', False) else .55) if hasattr(p, 'inset') else 0)); N.append(p.N[u]); U.append(p.auv[u]); w = p.W[u]; o = np.argsort(-w, 1)[:, :4]; w4 = np.take_along_axis(w, o, 1); w4[w4 < .02] = 0; w4 /= w4.sum(1, keepdims=True); o[w4 == 0] = 0; J.append(o); W.append(w4)
        for m in morphnames: MO[m].append(p.mo[m][u] if m in p.mo else np.zeros((len(u), 3)))
        if lod:   # 遠景は形が粗く、重なりの順が崩れて裂けて見える。内側の層は体へ引っ込め、上に載る物は少し浮かせる
            k = -(.007, .014)[lod - 1] if (hasattr(p, 'hide') and 'head' not in p.name) or p.name in ('arms', 'inner') else (.004, .006)[lod - 1] if p.name.startswith(ONTOP + ('collar', 'towel', 'shawl', 'hood')) else 0
            if k: V[-1] = V[-1] + p.N[u] * k * (1 if k > 0 else ss_(0, .05, p.V[u][:, 1] - .10)[:, None])
    c = np.concatenate; return dict(v=c(V), n=c(N), uv=c(U), j=c(J), w=c(W), t=c(T), pi=c(PI), mo={m: c(a) for m, a in MO.items()})

class Glb:
    def __init__(s): s.j = dict(asset=dict(version='2.0', generator='basou'), scene=0, scenes=[dict(nodes=[])], nodes=[], bufferViews=[], accessors=[], buffers=[{}]); s.b = bytearray()
    def view(s, data, target=None):
        while len(s.b) % 4: s.b.append(0)
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=len(data));
        if target: v['target'] = target
        s.b += data; s.j['bufferViews'].append(v); return len(s.j['bufferViews']) - 1
    def acc(s, a, typ, ct, target=None, mm=False):
        a = np.ascontiguousarray(a, {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[ct]); d = dict(bufferView=s.view(a.tobytes(), target), componentType=ct, count=len(a), type=typ)
        if mm: q = a.reshape(len(a), -1); d['min'] = q.min(0).tolist(); d['max'] = q.max(0).tolist()
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1
    def add(s, k, o): s.j.setdefault(k, []).append(o); return len(s.j[k]) - 1
    def image(s, arr, name, fmt, **kw):
        f = io.BytesIO(); Image.fromarray(arr).save(f, fmt, **kw); i = s.add('images', dict(bufferView=s.view(f.getvalue()), mimeType='image/' + fmt.lower(), name=name)); s.size = getattr(s, 'size', {}); s.size[name] = len(f.getvalue())
        if fmt == 'WEBP': s.ext('EXT_texture_webp'); return s.add('textures', dict(extensions=dict(EXT_texture_webp=dict(source=i)), sampler=0))
        return s.add('textures', dict(source=i, sampler=0))
    def ext(s, n):
        for k in ('extensionsUsed',):
            if n not in s.j.setdefault(k, []): s.j[k].append(n)
    def skeleton(s, J):
        """レスト回転は全骨単位。戻り: 骨ノード番号"""
        base = len(s.j['nodes'])
        for i, b in enumerate(BONES): t = J[b] - (J[BONES[PAR[i]]] if PAR[i] >= 0 else 0); s.j['nodes'].append(dict(name=b, translation=[float(x) for x in t]))
        for i, p in enumerate(PAR):
            if p >= 0: s.j['nodes'][base + p].setdefault('children', []).append(base + i)
        s.j['scenes'][0]['nodes'].append(base); return [base + i for i in range(len(BONES))]
    def skin(s, nodes, J):
        M = np.tile(np.eye(4), (len(BONES), 1, 1)); M[:, 3, :3] = [-J[b] for b in BONES]; return s.add('skins', dict(joints=nodes, inverseBindMatrices=s.acc(M.reshape(-1, 16), 'MAT4', 5126), skeleton=nodes[0]))
    def mesh(s, name, m, mat, skin=None):
        at = dict(POSITION=s.acc(m['v'], 'VEC3', 5126, 34962, True), NORMAL=s.acc(m['n'], 'VEC3', 5126, 34962), TEXCOORD_0=s.acc(m['uv'], 'VEC2', 5126, 34962), JOINTS_0=s.acc(m['j'], 'VEC4', 5121, 34962), WEIGHTS_0=s.acc(m['w'], 'VEC4', 5126, 34962))
        pr = dict(attributes=at, indices=s.acc(m['t'].ravel(), 'SCALAR', 5125 if len(m['v']) > 65535 else 5123, 34963), material=mat); me = dict(name=name, primitives=[pr])
        if m['mo']: pr['targets'] = [dict(POSITION=s.acc(d, 'VEC3', 5126, 34962, True)) for d in m['mo'].values()]; me['extras'] = dict(targetNames=list(m['mo'])); me['weights'] = [0.] * len(m['mo'])
        n = dict(name=name, mesh=s.add('meshes', me))
        if skin is not None: n['skin'] = skin
        s.j['scenes'][0]['nodes'].append(s.add('nodes', n))
    def save(s, path):
        while len(s.b) % 4: s.b.append(0)
        s.j['buffers'][0]['byteLength'] = len(s.b); j = json.dumps(s.j, ensure_ascii=False, separators=(',', ':')).encode()
        while len(j) % 4: j += b' '
        with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(s.b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(s.b), 0x4E4942) + bytes(s.b))
