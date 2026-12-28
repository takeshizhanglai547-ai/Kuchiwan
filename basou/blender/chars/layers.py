"""重ね着の突き抜け。動きの全コマで「内側の布が外の布より外へ出る深さ」を測り(measure)、組み立ての時に内側を引っ込める(settle)。
python layers.py [id,..|all] [clip,..] で数値の表を出す"""
import sys, os, numpy as np
from scipy.spatial import cKDTree
import geo
CLOTH = ('pants', 'inner', 'top', 'vest', 'apron', 'gown', 'boots', 'arms', 'shoes'); GAIT = ('walk', 'walk_old', 'walk_old2', 'trot_old', 'run', 'sprint', 'run_mad', 'carry_walk')
RANK = dict(arms=0, shoes=0, boots=1, inner=2, pants=2, top=3, vest=4, apron=4, gown=4)   # 大きいほど外。長靴とズボン・裾を入れた上着は静止時の多い方で決める
B = np.array([(a, b, 1 - a - b) for a, b in ((1/3, 1/3), (.6, .2), (.2, .6), (.2, .2), (.05, .475), (.475, .05), (.475, .475), (.9, .05), (.05, .9), (.05, .05))])
def dense(v, n, t): return np.einsum('kj,tjc->tkc', B, v[t]).reshape(-1, 3), np.einsum('kj,tjc->tkc', B, n[t]).reshape(-1, 3)
def sdist(P, Q, N, far=.07):
    """P から布(点群Q,法線N)への符号つき距離。布の縁より外は nan"""
    d, i = cKDTree(Q).query(P, distance_upper_bound=far); ok = np.isfinite(d); s = np.full(len(P), np.nan); q = P[ok] - Q[i[ok]]; n = N[i[ok]]; n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9); e = (q * n).sum(1); lat = np.sqrt(np.maximum((q * q).sum(1) - e * e, 0)); s[np.nonzero(ok)[0][lat < .006 + .25 * np.abs(e)]] = e[lat < .006 + .25 * np.abs(e)]; return s
def frames(clips, k):
    import anims as AN
    for c in clips:
        T, f = AN.sample(c); n = len(f) - 1
        for i in np.unique(np.linspace(0, n - 1, min(k, n)).astype(int)): yield c, i, f[i][2], f[i][1]
def order(i, o, amb):
    """i が内側・o が外側として正しい組か"""
    if o in ('arms', 'shoes') or i in ('shoes', 'boots'): return False
    if {i, o} in ({'pants', 'top'}, {'pants', 'inner'}): return amb.get((i, o), 0) > amb.get((o, i), 0)
    if (i, o) == ('pants', 'boots'): return amb.get((i, o), 0) > amb.get((o, i), 0)
    return RANK[i] < RANK[o]
def undercollar(near, gap=.0065, cap=.012):
    """折り襟のすぐ下の布を沈める（真っ暗に焼けた下の布が、襟の面から黒い穴のように突き出すのを防ぐ）"""
    for C in [p for p in near if p.name == 'collar' and 'row' in p.at]:
        r = C.at['row']; m = np.where((r > 3.5) & (r < 6.5))[0]; N = C.N[m]; Q = C.V[m]; e = np.r_[C.f[:, [0, 1]], C.f[:, [1, 2]], C.f[:, [2, 3]], C.f[:, [3, 0]]]; k = np.isin(e, m).all(1); e = e[k]; Q = np.r_[Q, C.V[e].mean(1)]; N = np.r_[N, C.N[e].mean(1)]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; T = cKDTree(Q)
        for p in near:
            if p.name not in ('top', 'vest', 'gown', 'inner'): continue
            for V, n in ((p.V, p.N), (p.hV, p.hN)):
                d, i = T.query(V, distance_upper_bound=.020); g = np.isfinite(d); h = np.zeros(len(V)); s = ((V[g] - Q[i[g]]) * N[i[g]]).sum(1); h[g] = np.clip(s + gap, 0, cap) * np.clip((.020 - d[g]) / .006, 0, 1); V -= N[np.where(g, i, 0)] * h[:, None]
def underskin(near, head, gap=.006, cap=.016):
    """襟ぐりより下の首・胸の肌を、すぐ上の布の内側へ沈める（肌が布の面から斑に突き出すのを防ぐ）"""
    C = [p for p in near if p.name in ('top', 'inner', 'vest', 'gown') and len(p.t)]
    if not C: return
    Q, N = [], []
    for p in C: t = p.t[~(p.at['lip'][p.t] > .02).any(1)] if 'lip' in p.at else p.t; q, n = dense(p.V, p.N, t); Q.append(q); N.append(n)
    Q, N = np.concatenate(Q), np.concatenate(N); T = cKDTree(Q); L = [p.V[(p.at['lip'] > .02) & (p.V[:, 1] > 4.6 / 7.5 * max(q.V[:, 1].max() for q in C))] for p in C if 'lip' in p.at]; L = np.concatenate(L) if L else np.zeros((0, 3)); E = cKDTree(L) if len(L) else None
    for p in head:
        if p.name not in ('head', 'farhead'): continue
        f0 = .022 if p.name == 'farhead' else 0.   # 遠景は形が粗いので、肌をさらに深く
        for V, B in ((p.V, p.at['Pb']), (p.hV, p.hat['Pb'])):
            d, i = T.query(V, distance_upper_bound=.045); e = E.query(V)[0] if E is not None else np.zeros(len(V)); deep = np.clip((e - .008) * .9, 0, .024) + f0 * np.clip((e - .004) / .01, 0, 1);   # 襟ぐりから離れるほど深く（胸と肩は動きで布とずれる）
            g = np.isfinite(d) & (B[:, 1] < 6.1); s = ((V[g] - Q[i[g]]) * N[i[g]]).sum(1); lat = np.sqrt(np.maximum(d[g] ** 2 - s ** 2, 0)); h = np.zeros(len(V)); h[g] = np.clip(s + gap + deep[g], 0, cap + deep[g]) * np.clip((.011 - lat) / .005, 0, 1); V -= N[np.where(g, i, 0)] * h[:, None]
def settle(parts, H, stoop, clips=None, k=10, gap=.0055, cap=.030, it=3):
    import anims as AN
    G = [p for p in parts if p.name in CLOTH and len(p.t)]; J = {b: np.asarray(v) for b, v in H.J.items()}; clips = clips or GAIT + ('sit', 'kick', 'punch1', 'idle'); pairs = []; amb = {}
    ot = {id(p): p.t[~(p.at['lip'][p.t] > .02).any(1)] if 'lip' in p.at else p.t for p in G}   # 裏地は「外の布」に数えない
    def rest(I, O): Q, N = dense(O.V, O.N, ot[id(O)]); return sdist(I.V, Q, N, .06)
    for O in G:
        for I in G:
            if I is O: continue
            s = rest(I, O); u = np.zeros(len(I.V), bool); u[ot[id(I)].ravel()] = True; c = u & (s < (.008 if RANK[I.name] < RANK[O.name] else 0)) & ((I.at['sa'] < .02) if 'sa' in I.at and O.name == 'vest' else True)
            if c.sum() > 20: amb[I.name, O.name] = c.mean(); pairs.append([I, O, c, np.zeros(len(I.V))])
    pairs = [q for q in pairs if order(q[0].name, q[1].name, amb)]
    F = list(frames(clips, k)); log = []
    for r in range(it):
        for q in pairs: q[3][:] = 0
        for c, i, L, X in F:
            ps = {}
            for p in {id(a): a for q in pairs for a in q[:2]}.values(): v, n, _ = AN.pose(dict(v=p.V, n=p.N, W=p.W, J=J, stoop=stoop), L, X, c); ps[id(p)] = v, n
            for I, O, m, need in pairs:
                w = np.nonzero(m)[0]; Q, N = dense(*ps[id(O)], ot[id(O)]); s = sdist(ps[id(I)][0][w], Q, N); s = np.where(np.isfinite(s), s, -1) + gap; need[w] = np.maximum(need[w], s)
        for I, O, m, need in pairs:
            log.append((r, I.name, O.name, int(m.sum()), round(float(need.max() - gap) * 1000, 1)))
            if need.max() <= gap * .5: continue
            g = np.unique(I.src, return_inverse=True)[1]; ng = g.max() + 1; a = np.zeros(ng); np.maximum.at(a, g, np.minimum(need, cap)); e = np.concatenate([g[I.t][:, [0, 1]], g[I.t][:, [1, 2]], g[I.t][:, [2, 0]]]); e = np.r_[e, e[:, ::-1]]; b = a.copy(); np.maximum.at(b, e[:, 0], a[e[:, 1]] * .8); a = b.copy(); c = np.bincount(e[:, 0], minlength=ng).clip(1)
            for _ in range(3): a = np.maximum(b * .9, .5 * a + .5 * np.bincount(e[:, 0], a[e[:, 1]], minlength=ng) / c)
            nh = np.stack([np.bincount(g, I.N[:, j], minlength=ng) for j in range(3)], 1); nh /= np.linalg.norm(nh, axis=1, keepdims=True) + 1e-9; dV = nh[g] * a[g][:, None]; I.V = I.V - dV; I.hV = I.hV - np.asarray(I.M2 @ dV)
    print('重ね着', ' '.join(f'{r}:{a}<{b} {d}mm' for r, a, b, _, d in log), flush=True)
def measure(name, clips, k=99, src=None):
    """仕上がった LOD0 で、静止時に隠れている頂点が布の外へ出た最大の深さ[mm]・出た面積[cm2]・そのコマ"""
    import anims as AN
    if src: m, pi, pn = src
    else: m = AN.rawmesh(name); z = np.load(geo.TMP + f'/raw/{name}.npz', allow_pickle=True); pi, pn = z['pi'], list(z['pn'])
    nb = len(pi); t = m['t'][(m['t'] < nb).all(1)]; out = {}; T = {i: t[(pi[t] == i).all(1)] for i, n in enumerate(pn) if n in CLOTH}
    ip = {i: a for i, a in T.items() if len(a)}; M = lambda i: dict(v=m['v'][:nb], n=m['n'][:nb], W=m['W'][:nb], J=m['J'], stoop=m['stoop']); mm = M(0); I0 = {i: np.einsum('kj,tjc->tkc', B[:7], mm['v'][a]).reshape(-1, 3) for i, a in ip.items()}; prs = []
    amb = {}
    for o, to in ip.items():
        Q, N = dense(mm['v'], mm['n'], to)
        for i in ip:
            if i == o: continue
            s = sdist(I0[i], Q, N, .06); c = s < (.008 if RANK[pn[i]] < RANK[pn[o]] else 0)
            if c.sum() > 30: amb[pn[i], pn[o]] = c.mean(); prs.append((i, o, c))
    prs = [q for q in prs if order(pn[q[0]], pn[q[1]], amb)]
    for c, f, L, X in frames(clips, k):
        v, n, _ = AN.pose(mm, L, X, c)
        for i, o, h in prs:
            Q, N = dense(v, n, ip[o]); P = np.einsum('kj,tjc->tkc', B[:7], v[ip[i]]).reshape(-1, 3); s = sdist(P[h], Q, N); a = np.linalg.norm(np.cross(v[ip[i][:, 1]] - v[ip[i][:, 0]], v[ip[i][:, 2]] - v[ip[i][:, 0]]), axis=1) / 2 / 7; a = np.repeat(a, 7)[h]; bad = np.nan_to_num(s, nan=-1) > .0015; k_ = (pn[i] + '>' + pn[o]); r = (float(a[bad].sum() * 1e4), float(np.nanmax(np.where(np.isfinite(s), s, -1)) * 1000) if bad.any() else 0., c, f); out[k_] = max(out.get(k_, (0, 0, '', 0)), r)
    return out
def geosrc(near, H, stoop):
    import core
    core.lodgen(near)
    for p in near: p.auv = p.uv
    q = core.mesh(near, 0, []); W = np.zeros((len(q['v']), 53)); [np.add.at(W, (np.arange(len(W)), q['j'][:, k]), q['w'][:, k]) for k in range(4)]; return dict(v=q['v'], n=q['n'], t=q['t'], W=W, J={b: np.asarray(v) for b, v in H.J.items()}, stoop=stoop), q['pi'], [p.name for p in near]
def shot(src, path, jobs=(('run', .75), ('run', .25), ('walk', .5), ('walk_old', .5), ('sprint', .7), ('sit', 0.)), ys=.62):
    import anims as AN; from prev import render, sheet
    m, pi, pn = src; pal = dict(pants=(.15, .15, .7), top=(.7, .7, .6), vest=(.5, .15, .2), apron=(.2, .5, .7), gown=(.6, .1, .2), inner=(.9, .6, .1), boots=(.1, .5, .2), arms=(.8, .5, .4)); ims = []
    for c, u in jobs:
        T, f = AN.sample(c); i = int(u * (len(f) - 1)); v, n, _ = AN.pose(m, f[i][2], f[i][1], c)
        for x in (1.6, -1.6): ims.append(render([dict(v=v, n=n, t=m['t'][pi[m['t'][:, 0]] % 100 == k], color=pal.get(nm, (.4, .4, .4)), rough=.8) for k, nm in enumerate(pn) if (pi[m['t'][:, 0]] % 100 == k).any()], (x, .9, 2.4), (0, ys * m['J']['pelvis'][1] / .9 + .1, 0), 26, 330, 400, ss=1, sm=1024))
    sheet(ims, 6, path)
if __name__ == '__main__':
    import specs; ids = list(specs.ALL) if len(sys.argv) < 2 or sys.argv[1] == 'all' else sys.argv[1].split(','); cl = sys.argv[2].split(',') if len(sys.argv) > 2 else ('walk', 'walk_old', 'walk_old2', 'run', 'trot_old')
    for i in ids: print(i, ' | '.join(f'{k} {a:.1f}cm2 {d:.0f}mm {c}@{f}' for k, (a, d, c, f) in measure(i, cl).items() if a > .05) or '突き抜けなし', flush=True)
