"""服: 全身タイツのヘルパ形状から切り出し、ゆとりを足し、PBD布シムで皺を作る"""
import numpy as np, geo
from scipy.spatial import cKDTree
from human import BI
from core import Part
from paint import ss
from prev import normals, tri

class Suit:
    def __init__(s, H):
        s.H = H; f = H.group('helper-tights'); s.f, s.u, (s.V, s.W, s.b) = geo.compact(f, H.V, H.W, H.Pb); s.t = tri(s.f); s.N = normals(s.V, s.t); J = H.J; s.sa = np.full(len(s.V), -1.)   # 腕パラメータ 0肩 1肘 2手首
        s.ang = np.zeros(len(s.V))
        for sd, sg in (('l', 1), ('r', -1)):
            a, e, w = J['upperarm_' + sd], J['lowerarm_' + sd], J['hand_' + sd]; m = s.W[:, [BI['upperarm_' + sd], BI['lowerarm_' + sd], BI['hand_' + sd]]].sum(1) > .5; p = s.V[m]; l1, l2 = e - a, w - e; t1 = (p - a) @ l1 / (l1 @ l1); t2 = (p - e) @ l2 / (l2 @ l2); s.sa[m] = np.where(t2 > 0, 1 + t2, np.minimum(t1, 1)); ax = (w - a) / np.linalg.norm(w - a); dn = np.array([0, -1, 0]) - ax * -ax[1]; dn /= np.linalg.norm(dn); fw = np.cross(ax, dn) * sg; q = p - np.where((t2 > 0)[:, None], e + np.outer(t2, l2), a + np.outer(t1, l1)); s.ang[m] = np.arctan2(q @ fw, -q @ dn)   # 0=上, ±π=下
        s.waist = J['spine_01'][1] + .02 * H.height; s.crotch = J['thigh_l'][1] - .055 * H.height; s.hip = J['thigh_l'][1]
        s.col = [(s.V, s.t)]   # 衝突体
        s.B = cKDTree(s.V)
    def body(s): o = 0; V, T = [], []; [(V.append(v), T.append(t + sum(len(q) for q in V[:-1]))) for v, t in s.col]; return np.concatenate(V), np.concatenate(T)
    def cut(s, keep): fm = s.f[keep]; f, u, (V, W, b, sa, ang, N) = geo.compact(fm, s.V, s.W, s.b, s.sa, s.ang, s.N); return dict(f=f, V=V.copy(), W=W.copy(), b=b, sa=sa, ang=ang, N=N)
    def fc(s, a): return a[s.f].mean(1)

def smooth_loop(V, loop, it=8, axes=(1, 1, 1)):
    l = np.array(loop); a = np.array(axes, float)
    for _ in range(it): p = V[l]; V[l] += ((np.roll(p, 1, 0) + np.roll(p, -1, 0)) / 2 - p) * .5 * a

def top(S, H, hem=None, neck='crew', sleeve=1.95, ease=.014, sl_ease=.014, belly=0, skirt=None, rows=7, flare=.05, grow=1.035, sl_grow=1.05, gather=None, steps=100, neckdrop=0, thick=.006, g=5., name='top', lod=(2200, 420), paint=None, density=1., smooth_t=10, open_v=None, tuck=False, collide=True, sleeve_smooth=6, bend=.12, only=None):
    """hem: 裾の高さ[m]（None=腰骨下）。skirt: 裾を股より下げるときの高さ[m]。neck: crew/v/boat/square/high"""
    h = H.height; hem = S.hip + .01 * h if hem is None else hem; cuty = max(hem, S.crotch + .035 * h); b = S.b
    def oval(rx, f, bk=.60): z = b[:, 2] - .15; return (1 - np.hypot(b[:, 0] / rx, z / np.where(z > 0, f, bk))) * (b[:, 1] > 4.9) - (b[:, 1] <= 4.9)
    nf = {'crew': lambda: oval(.66, .74), 'high': lambda: np.maximum(oval(.50, .50, .45), b[:, 1] - 6.02), 'boat': lambda: oval(1.0, .86, .66), 'square': lambda: np.maximum(oval(.86, .74, .66), np.where(b[:, 2] > .25, np.minimum(b[:, 1] - 4.78, .66 - np.abs(b[:, 0])), -1)), 'v': lambda: np.maximum(oval(.68, .72), np.where(b[:, 2] > .25, b[:, 1] - 4.45 - np.abs(b[:, 0]) * 1.75, -1))}[neck]() + neckdrop
    nf = np.where(np.abs(b[:, 0]) > 1.45, -1, nf); cv = S.fc(S.V[:, 1]); arm = S.fc((S.sa > -.5).astype(float)) > .5; keep = (S.fc(nf) < 0) & ((cv > cuty) | arm) & ~(arm & (S.fc(S.sa) > sleeve)); keep = keep if only is None else keep & only(b[S.f].mean(1)); G = S.cut(keep); f, V, W = G['f'], G['V'], G['W']; n = len(V)
    # 端を揃える
    for l in geo.loops(f):
        l = np.array(l); y = V[l, 1].mean(); sa = G['sa'][l].mean()
        if sa > .5:
            sd = 'l' if V[l, 0].mean() > 0 else 'r'; a, e, w = H.J['upperarm_' + sd], H.J['lowerarm_' + sd], H.J['hand_' + sd]; o, d, k = (e, w - e, sleeve - 1) if sleeve > 1 else (a, e - a, sleeve); L = np.linalg.norm(d); d = d / L; q = (V[l] - o) @ d; V[l] += np.outer(k * L - q, d)
        elif abs(y - cuty) < .06 * h: V[l, 1] = cuty
        else: smooth_loop(V, l, 10)
    N = normals(V, tri(f)); N = geo.smooth(N, f, 3, .5, keep_boundary=False); N /= np.linalg.norm(N, axis=1, keepdims=True)
    isarm = ss(-.2, .25, G['sa']); y = V[:, 1]; E = ease(G) if callable(ease) else np.full(n, ease); E = E + belly * ss(S.waist + .16 * h, S.waist, y) * ss(-.02, .06, V[:, 2]); SE = sl_ease(G) if callable(sl_ease) else np.full(n, sl_ease); V0 = V + N * (E * (1 - isarm) + SE * isarm)[:, None]
    V0 = geo.smooth(V0, f, smooth_t, .5, mask=(1 - isarm)); V0 = geo.smooth(V0, f, sleeve_smooth, .5, mask=isarm); V0 = geo.push_out(V0, S.V, S.t, .004)
    bt = lambda c: np.array(c)
    if skirt is not None:
        lp = [l for l in geo.loops(f) if abs(V[l, 1].mean() - cuty) < .02][0]; lp = np.array(lp); c = V0[lp].mean(0); P = V0[lp]; add, fa, att = [], [], []; prev = lp; o = len(V0)
        for r in range(1, rows + 1):
            t = r / rows; yy = cuty + (skirt - cuty) * t; q = P - c; rad = np.linalg.norm(q[:, [0, 2]], axis=1, keepdims=True); d = q / rad; d[:, 1] = 0; e = rad + (flare(t, d) if callable(flare) else flare * t)[:, None] if callable(flare) else rad + flare * t; p = c + d * e; p[:, 1] = yy; add.append(p); idx = o + (r - 1) * len(lp) + np.arange(len(lp)); a, b_ = prev, np.roll(prev, -1); fa.append(np.stack([b_, a, idx, np.roll(idx, -1)], 1)); prev = idx
        V0 = np.concatenate([V0] + add); f = np.concatenate([f] + fa); m = len(V0) - n; d, i = S.B.query(V0[n:], k=16); wt = np.exp(-(d - d[:, :1]) / .02); wt /= wt.sum(1, keepdims=True); Wn = (S.W[i] * wt[..., None]).sum(1)
        for sd in 'lr': cw = Wn[:, [BI['calf_' + sd], BI['foot_' + sd], BI['ball_' + sd]]].sum(1); Wn[:, BI['calf_' + sd]] = cw * .45; Wn[:, BI['thigh_' + sd]] += cw * .55; Wn[:, [BI['foot_' + sd], BI['ball_' + sd]]] = 0
        W = np.concatenate([W, Wn]); G['b'] = np.concatenate([G['b'], np.c_[V0[n:, 0], V0[n:, 1], V0[n:, 2]] / H.k / 1.0]); G['sa'] = np.concatenate([G['sa'], np.full(m, -1.)]); G['ang'] = np.concatenate([G['ang'], np.zeros(m)]); isarm = np.concatenate([isarm, np.zeros(m)])
        # 巻き方向の確認
        fn = np.cross(V0[fa[0][:, 1]] - V0[fa[0][:, 0]], V0[fa[0][:, 2]] - V0[fa[0][:, 0]]); out = V0[fa[0]].mean(1) - c
        if (fn * out).sum() < 0: f[-rows * len(lp):] = f[-rows * len(lp):, ::-1]
        Wm = np.clip(ss(cuty + .05 * h, cuty - .05, V0[:, 1]), 0, 1) * (1 - isarm); W = geo.smooth(W, f, 3, .5, mask=Wm, keep_boundary=False); W /= W.sum(1, keepdims=True)
    n = len(V0); G.update(f=f, W=W, y=V0[:, 1]); M, hf = geo.subdiv(n, f); hv = M @ V0; hsa = M @ G['sa']; harm = M @ isarm; pin = np.zeros(len(hv)); bl = [np.array(l) for l in geo.loops(hf)]
    for l in bl:
        ymean = hv[l, 1].mean()
        if ymean > S.waist + .2 * h and hsa[l].mean() < .5: pin[l] = 1   # 襟ぐり
    gr = (grow(G) if callable(grow) else np.full(n, grow)) * (1 - isarm) + (sl_grow(G) if callable(sl_grow) else np.full(n, sl_grow)) * isarm; gr = M @ gr; th = np.full(len(hv), thick)
    if tuck: pin = np.where(np.isin(np.arange(len(hv)), np.concatenate([l for l in bl if hv[l, 1].mean() < S.waist + .05 * h] or [[]]).astype(int)), 1, pin)
    if gather is not None:   # [(袖パラメータ, 締め, 幅)] ゴム: 腕に寄せて固定
        for s0, sq, w in gather:
            k = np.exp(-((hsa - s0) / w) ** 2) * (hsa > 0); _, i = S.B.query(hv); tight = S.V[i] + S.N[i] * sq; hv = hv * (1 - k[:, None]) + tight * k[:, None]; pin = np.maximum(pin, np.where(k > .6, 1, pin))
    bv, bt = S.body(); x = geo.cloth(hv, hf, bv, bt, thick=th, pin=pin, grow=gr, steps=steps, g=g, rest=None, bend=bend) if steps else hv
    x = geo.smooth(x, hf, 2, .4)
    if gather is not None and sleeve > 1.8: x = cuff(S, x, M @ V0, hsa, sleeve)
    W = G['W'] = rebind(S, x[:n], G['sa'], W, isarm if skirt is not None else None, cuty)
    if collide: S.col.append((x, tri(hf)))
    def key(V, ff, at):
        k = np.zeros(ff.shape, int); a = tidy(((at['sa'][ff] > -.5).mean(1) > .5).astype(int), ff) > 0; c = V[ff].mean(1); nz = np.cross(V[ff[:, 2]] - V[ff[:, 0]], V[ff[:, 3]] - V[ff[:, 1]]); fr = c[:, 2] > side_z(S, c); k[:] = tidy(np.where(a, np.where(c[:, 0] > 0, 2, 4), np.where(fr, 0, 1)), ff)[:, None]; an = at['ang'][ff]
        ks = np.where(c[:, 0] > 0, 2, 4)[:, None] + np.zeros((1, 4), int); wrap = (np.ptp(an, 1) > np.pi); up = (an > 0).astype(int); ks = ks + 0; k[a] = ks[a]; m = a & wrap; k[m] += (an[m].mean(1) > 0).astype(int)[:, None] * 0 + 0
        ed = np.zeros(len(V), bool); ed[np.unique(geo.boundary(ff))] = True; sa_ = at['sa']; notarm = np.zeros(len(V), bool); notarm[ff[~a].ravel()] = True
        for sg in (1, -1):
            sel = a & (c[:, 0] * sg > 0)
            if sel.sum() > 20: far = sa_ > sa_[np.unique(ff[sel])].max() - .12; k[tubecut(V, ff, at['ang'], sel, (notarm, ed & far))] += 1
        return k
    p = Part(name, V0, f, W, paint, lod, key=key, hi=x, attr=dict(b=G['b'], sa=G['sa'], ang=G['ang'], y=V0[:, 1:2][:, 0]), density=density); p.G = G; fin(p, S); return p

def tidy(k, ff, amin=.04):
    """面ごとの切り分けの飛び地をなくす（1点だけで繋がった面はUVが裂けて筋になる）"""
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components as cc
    n = len(ff); a = ff; b = np.roll(ff, -1, 1); lo, hi = np.minimum(a, b).ravel(), np.maximum(a, b).ravel(); fi = np.repeat(np.arange(n), 4); m = lo != hi; key = lo[m] * (ff.max() + 1) + hi[m]; fi = fi[m]; o = np.argsort(key); key, fi = key[o], fi[o]; e = np.where(key[1:] == key[:-1])[0]; p, q = fi[e], fi[e + 1]; k = np.asarray(k).astype(int).copy()
    for _ in range(12):
        s = k[p] == k[q]; c, l = cc(sp.coo_matrix((np.ones(s.sum()), (p[s], q[s])), (n, n)), directed=False); z = np.bincount(l); big = np.array([z[np.unique(l[k == g])].max() if (k == g).any() else 0 for g in range(k.max() + 1)] if len(k) else []); bad = z[l] < amin * big[k]
        if not bad.any(): break
        for u, v in ((p, q), (q, p)): w = bad[u] & ~bad[v]; k[u[w]] = k[v[w]]
    return k

def cuff(S, x, hv, hsa, send, r0=.009, L0=.03, L1=.085):
    """袖口を手首に沿った筒に整える（布シムで外へめくれるのを防ぐ）"""
    J = S.H.J; x = x.copy()
    for sd, sg in (('l', 1), ('r', -1)):
        a, e, w = J['upperarm_' + sd], J['lowerarm_' + sd], J['hand_' + sd]; l2 = w - e; L = np.linalg.norm(l2); ax = l2 / L; end = (send - 1) * L; u = np.cross(ax, [0, 0, 1.]); u /= np.linalg.norm(u); v = np.cross(ax, u)
        m = np.where((hsa > 1.2) & (hv[:, 0] * sg > 0))[0]; t = (hv[m] - e) @ ax; q = hv[m] - e - np.outer(t, ax); th = np.arctan2(q @ v, q @ u); t = np.minimum(t, end)
        b = S.V - e; bt = b @ ax; k = (S.V[:, 0] * sg > 0) & (np.abs(bt - (L - .014)) < .012) & (np.linalg.norm(b - np.outer(bt, ax), axis=1) < .055); bq = b[k] - np.outer(bt[k], ax); br = np.linalg.norm(bq, axis=1); bth = np.arctan2(bq @ v, bq @ u); wg = np.exp(-((np.angle(np.exp(1j * (th[:, None] - bth[None])))) / .5) ** 2); R = (wg * br).sum(1) / (wg.sum(1) + 1e-9) + r0
        n = np.cos(th)[:, None] * u + np.sin(th)[:, None] * v; tg = e + np.outer(t, ax) + n * R[:, None]; f = ss(end - L1, end - L0, t)[:, None]; x[m] = x[m] * (1 - f) + tg * f
    return x

def rebind(S, x, sa, W, isarm=None, cuty=None):
    """垂れた後の位置で骨の重みを取り直す（裾がずり落ちた分、元の頂点の重みでは腿が突き抜けるため）。袖口は手首の曲げに巻き込まない"""
    arm = sa > -.5; o = W.copy()
    for g, m in ((S.sa > -.5, arm), (S.sa <= -.5, ~arm)):
        if isarm is not None and not (m & arm).any(): m = m & (x[:, 1] > cuty + .02)
        if not m.any(): continue
        d, i = cKDTree(S.V[g]).query(x[m], k=8); w = np.exp(-(d - d[:, :1]) / .015); w /= w.sum(1, keepdims=True); q = (S.W[g][i] * w[..., None]).sum(1); k = ss(-.45, .1, sa[m])[:, None] if (m & arm).any() else 0; o[m] = q if np.isscalar(k) else q * k + o[m] * (1 - k)
    for sd in 'lr':
        ix = [b for n, b in BI.items() if n == 'hand_' + sd or n.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb') and n.endswith('_' + sd)]; o[:, BI['lowerarm_' + sd]] += o[:, ix].sum(1); o[:, ix] = 0
    return o / o.sum(1, keepdims=True)

def fin(p, S):
    J = S.H.J; p.meta = dict(cz=J['spine_03'][2], h=S.H.height, ax=J['upperarm_l'][0] + .005, ay=J['upperarm_l'][1] - .05, wy=S.waist, cy=S.crotch + .02); hv, hf = p.hiw, p.hfw; b = np.unique(geo.boundary(hf)); p.hat['bd'] = (cKDTree(hv[b]).query(hv)[0] if len(b) else np.ones(len(hv)))[p.mp]

def tubecut(V, ff, an, sel, ends):
    """筒の内側線(±π)に沿う最短経路で切る。sel=筒の面。ends=(始点候補mask, 終点候補mask)。戻り: 切れ目の片側の角(面×4)"""
    import scipy.sparse as sp; from scipy.sparse.csgraph import dijkstra
    n = len(V); e = geo.edges(ff[sel]); w = np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1) * (1 + 40 * (np.pi - np.abs(an[e]).mean(1)) ** 2); A = sp.coo_matrix((w, (e[:, 0], e[:, 1])), (n, n)).tocsr(); u = np.unique(ff[sel]); a = u[ends[0][u]]; b = u[ends[1][u]]; a = a[np.argmax(np.abs(an[a]))]; b = b[np.argmax(np.abs(an[b]))]
    _, pr = dijkstra(A, directed=False, indices=a, return_predecessors=True); path = [b]
    while path[-1] != a and pr[path[-1]] >= 0: path.append(pr[path[-1]])
    on = np.zeros(n, bool); on[path] = True; z = np.exp(1j * an)[ff].mean(1); P = {int(q): i for i, q in enumerate(path)}; out = np.zeros(ff.shape, bool)
    # 経路の向きに対する面の左右で判定（角度より頑健）
    L = np.zeros(len(ff)); nb = np.zeros(len(ff), bool)
    for i in np.where(sel & on[ff].any(1))[0]:
        q = ff[i]; idx = [P[int(k)] for k in q if on[k]]
        if len(set(idx)) >= 2:   # 経路の辺を含む面: 巻き方向で左右が決まる
            for k in range(4):
                a_, b_ = int(q[k]), int(q[(k + 1) % 4])
                if on[a_] and on[b_] and a_ != b_ and abs(P[a_] - P[b_]) == 1: L[i] = np.sign(P[b_] - P[a_]); nb[i] = True
    # 点だけ接する面は、経路に触れる隣接面を通じて伝播
    ec = {}
    for i in np.where(sel & on[ff].any(1))[0]:
        for k in range(4):
            a_, b_ = int(ff[i][k]), int(ff[i][(k + 1) % 4])
            if a_ != b_ and (on[a_] != on[b_]): ec.setdefault((min(a_, b_), max(a_, b_)), []).append(i)
    for _ in range(6):
        for l in ec.values():
            if len(l) == 2:
                x, y = l
                if nb[x] and not nb[y]: L[y] = L[x]; nb[y] = True
                elif nb[y] and not nb[x]: L[x] = L[y]; nb[x] = True
    out = (L > 0)[:, None] & on[ff]; return out

def seamv(ff, an, a):
    """袖下の継ぎ目頂点: 角度が正の面と負の面の両方に接する頂点"""
    n = ff.max() + 1; pos = np.zeros(n, bool); neg = np.zeros(n, bool); m = np.sign(np.where(np.abs(an) > .4, an, 0).sum(1)); lowf = (np.abs(an) > 2.0).any(1) & a; pos[ff[lowf & (m > 0)].ravel()] = True; neg[ff[lowf & (m <= 0)].ravel()] = True; return (pos & neg)[ff]
def side_z(S, c):
    """脇線の前後位置"""
    J = S.H.J; ys = [J['calf_l'][1], J['thigh_l'][1], J['spine_02'][1], J['upperarm_l'][1]]; zs = [J['calf_l'][2], J['thigh_l'][2] - .005, J['spine_02'][2] - .005, J['upperarm_l'][2]]; return np.interp(c[:, 1], ys, zs)

def pants(S, H, waist=None, end=None, ease=.010, grow=1.04, gather=None, steps=110, name='pants', lod=(1500, 300), paint=None, density=.9, thick=.005, g=5., smooth_t=8, balloon=None, bend=.12):
    """end: 裾の高さ[m]。gather: 裾ゴム(True)。balloon(t): 腰0→裾1 の膨らみ[m]"""
    h = H.height; waist = S.waist + .02 * h if waist is None else waist; end = H.J['foot_l'][1] + .028 if end is None else end; cv = S.fc(S.V[:, 1]); arm = S.fc((S.sa > -.5).astype(float)) > .5; G = S.cut((cv < waist) & (cv > end) & ~arm); f, V, W = G['f'], G['V'], G['W']; n = len(V)
    lp = geo.loops(f)
    for l in lp: V[l, 1] = waist if V[l, 1].mean() > S.crotch else end
    N = normals(V, tri(f)); N = geo.smooth(N, f, 3, .5, keep_boundary=False); N /= np.linalg.norm(N, axis=1, keepdims=True); t = np.clip((S.crotch - V[:, 1]) / (S.crotch - end), 0, 1); E = np.full(n, ease) if not callable(ease) else ease(t, G)
    if balloon is not None: E = E + balloon(t)
    inner = np.clip((-np.sign(V[:, 0]) * N[:, 0]), 0, 1) * ss(0, .25, t) + 0; E = E * (1 - .35 * inner); V0 = V + N * E[:, None]; mid = np.abs(V[:, 0]) < .002; V0[mid, 0] = 0
    mk = np.ones(n); V0 = geo.smooth(V0, f, smooth_t, .5, mask=mk); V0 = geo.push_out(V0, S.V, S.t, .003); G['y'] = V0[:, 1]; M, hf = geo.subdiv(n, f); hv = M @ V0; pin = np.zeros(len(hv))
    for l in geo.loops(hf):
        l = np.array(l)
        if hv[l, 1].mean() > S.crotch: pin[l] = 1
        elif gather is not None: _, i = S.B.query(hv[l]); hv[l] = S.V[i] + S.N[i] * gather; hv[l, 1] = end; pin[l] = 1
    bv, bt = S.body(); gr = M @ (grow(t) if callable(grow) else np.full(n, grow)); x = geo.cloth(hv, hf, bv, bt, thick=thick, pin=pin, grow=gr, steps=steps, g=g, bend=bend); x = geo.smooth(x, hf, 2, .4); S.col.append((x, tri(hf)))
    d, i = S.B.query(x[:n], k=8); w = np.exp(-(d - d[:, :1]) / .015); w /= w.sum(1, keepdims=True); W = G['W'] = (S.W[i] * w[..., None]).sum(1); W /= W.sum(1, keepdims=True)
    leg = np.where(V[:, 0] > 0, 1, -1); cx = np.where(leg > 0, 1, -1) * np.interp(-V[:, 1], [-H.J['thigh_l'][1], -H.J['calf_l'][1], -H.J['foot_l'][1]], [H.J['thigh_l'][0], H.J['calf_l'][0], H.J['foot_l'][0]]); cz = np.interp(-V[:, 1], [-H.J['thigh_l'][1], -H.J['calf_l'][1], -H.J['foot_l'][1]], [H.J['thigh_l'][2], H.J['calf_l'][2], H.J['foot_l'][2]]); an = np.arctan2(V[:, 2] - cz, (V[:, 0] - cx) * leg)   # 0=外側, ±π=内股
    def key(V, ff, at):
        c = V[ff].mean(1); return tidy(np.where(c[:, 0] > 0, 0, 2) + (np.sin(at['ang'][ff]).mean(1) > 0), ff)
    p = Part(name, V0, f, W, paint, lod, key=key, hi=x, attr=dict(b=G['b'], t=t, ang=an, y=V0[:, 1]), density=density); p.G = G; fin(p, S); return p

def shoes(S, H, up=None, off=.006, sole=.018, toe=.012, name='shoes', lod=(420, 100), paint=None, density=.45, shaft=0.0, steps=0):
    """足のタイツ形状から靴/長靴。H は lift=sole で作ってあること"""
    h = H.height; up = H.J['foot_l'][1] + .04 if up is None else up; cv = S.fc(S.V[:, 1]); G = S.cut(cv < up); f, V, W = G['f'], G['V'], G['W']; n = len(V)
    for l in geo.loops(f): V[l, 1] = up
    N = normals(V, tri(f)); N = geo.smooth(N, f, 2, .5, keep_boundary=False); N /= np.linalg.norm(N, axis=1, keepdims=True); hy = V[:, 1] - sole; low = ss(.05, .0, hy); E = off + shaft * ss(H.J['foot_l'][1], up, V[:, 1]); V0 = V + N * np.broadcast_to(E, (n,))[:, None] * np.array([1, 1, 1]); V0 = geo.smooth(V0, f, 5, .5, mask=ss(.12, .03, hy) + .5 * ss(.1, .2, hy))
    fz = V0[:, 2] - H.J['ball_l'][2]; V0[:, 2] += toe * ss(0, .06, fz); bot = V0[:, 1] < sole + .022; V0[bot, 1] = np.where(V0[bot, 1] < sole + .010, 0.0, (V0[bot, 1] - sole - .010) / .012 * .03); M, hf = geo.subdiv(n, f); x = M @ V0; x = geo.smooth(x, hf, 1, .4, mask=(x[:, 1] > .02)); S.col.append((x, tri(hf)))
    def key(V, ff, at): c = V[ff].mean(1); nn = np.cross(V[ff[:, 2]] - V[ff[:, 0]], V[ff[:, 3]] - V[ff[:, 1]]); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; s = (c[:, 0] > 0) * 3; b = (nn[:, 1] < -.75) & (c[:, 1] < .05); q = np.where(c[:, 0] > 0, c[:, 0] - (H.J['foot_l'][0]), -(c[:, 0] - H.J['foot_r'][0])) > 0; return s + np.where(b, 2, q * 1)
    p = Part(name, V0, f, W, paint, lod, key=key, hi=x, attr=dict(b=G['b'], y=V0[:, 1], z=V0[:, 2]), density=density); return p

def ring(S, H, src, w, h_, off=.004, name='collar', lod=(160, 30), paint=None, density=.6, rows=3, lean=.35, k=1.0, back=0., front_open=0.):
    """襟ぐりのループから立ち上がる帯（襟・首回り）。src: top の Part"""
    V = src.V; f = src.f; G = src.G; Vw = src.hiw; n = src.M.shape[1]; Vw = Vw[:n]; fw = src.G['f']; cand = [l for l in geo.loops(fw) if Vw[l, 1].mean() > S.waist + .2 * H.height and G['sa'][l].mean() < .5]; cand = [q for q in cand if abs(Vw[q, 0].mean()) < .05]; l = np.array(min(cand, key=lambda q: np.linalg.norm(Vw[q] - np.roll(Vw[q], 1, 0), axis=1).sum())); P = Vw[l]; c = P.mean(0); o, ff, W, at = [], [], [], []; m = len(l); q = P - c; q[:, 1] = 0; q /= np.linalg.norm(q, axis=1, keepdims=True); fr = q[:, 2]
    for r in range(rows + 1): t = r / rows; o.append(P + q * (off + w * np.sin(np.pi * t) - lean * h_ * t)[:, None] * k if False else P + q * (off * (1 - t) + w * np.sin(np.pi * min(1, t)) - lean * h_ * t) + np.outer(np.ones(m), [0, h_ * t, 0]) * (1 + back * np.clip(-fr, 0, 1))[:, None]); W.append(src.G['W'][l]); at.append(np.full(m, t))
    for r in range(rows): i = np.arange(m) + r * m; j = np.roll(np.arange(m), -1) + r * m; ff.append(np.stack([j, i, i + m, j + m], 1))
    v = np.concatenate(o); ff = np.concatenate(ff); fn = normals(v, tri(ff)); 
    if (fn * np.tile(q, (rows + 1, 1))).sum() < 0: ff = ff[:, ::-1]
    a = np.arctan2(np.tile(q[:, 0], rows + 1), np.tile(q[:, 2], rows + 1)); p = Part(name, v, ff, np.concatenate(W), paint, lod, attr=dict(t=np.concatenate(at), th=a, b=np.tile(src.G['b'][l], (rows + 1, 1))), key=lambda V, g_, A: _wk(g_, A['th']), density=density); return p
def _wk(f, th): k = np.zeros(f.shape, int); t = th[f]; w = np.ptp(t, 1) > np.pi; k[w] = (t[w] < 0); return k
