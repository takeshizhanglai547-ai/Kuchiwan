"""手と前腕が服や体に入る分だけ、手首の目標を外へ押し出す補正を求めて clip_fix.json に書く（作業用。anims.py はこの表を読むだけ）
python motion_fix.py [clip,..] [--who ume,oyaji]"""
import sys, json, os, numpy as np
from scipy.spatial import cKDTree
import anims as AN, motion_qc as Q
SKIP = ('aim_pistol', 'aim_rifle', 'fire', 'reload', 'drive', 'ride_scooter', 'ride_bike', 'ride_horse', 'carry_idle', 'carry_walk', 'fish')   # 物を持つ手の位置は動かさない
a = sys.argv[1:]; who = (a[a.index('--who') + 1] if '--who' in a else 'ume,oyaji').split(','); L = a[0].split(',') if a and a[0][0] != '-' else [n for n in AN.CL if n not in SKIP]
fn = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'clip_fix.json'); FX = AN.fixes(); PAD = .004
for name in L:
    c = AN.CL[name]; T, fr = AN.sample(name); n = len(fr); K = min(n, max(9, int(c['dur'] * 10) + 1)); ix = np.unique(np.linspace(0, n - 1, K).round().astype(int)); K = len(ix); O = {s: np.zeros((K, 3)) for s in 'lr'}
    if name in FX: O = {s: np.array([[np.interp(u, np.linspace(0, 1, len(FX[name][s])), np.array(FX[name][s])[:, k]) for k in range(3)] for u in np.linspace(0, 1, K)]) if s in FX[name] else O[s] for s in 'lr'}
    d0 = 0
    for it in range(6):
        T, fr = AN.sample(name); worst = 0.; dO = {s: np.zeros((K, 3)) for s in 'lr'}
        for w in who:
            m, ar, lg, tr = Q.groups(w)
            for k, i in enumerate(ix):
                v, nn, _ = AN.pose(m, fr[i][2], fr[i][1], name); T_ = cKDTree(v[tr])
                for s in 'lr':
                    P = v[ar[s]]; d, j = T_.query(P, k=5, distance_upper_bound=.07); ok = np.isfinite(d).all(1)
                    if not ok.any(): continue
                    N = nn[tr][j[ok]]; sd = ((P[ok][:, None] - v[tr][j[ok]]) * N).sum(2); q = np.where((sd < PAD).all(1), PAD - sd.max(1), 0)
                    if (q > PAD).sum() < 4: continue
                    top = np.argsort(q)[-12:]; dep = np.sort(q)[-4]; dr = (N[top].mean(1) * q[top, None]).sum(0); dr[1] *= .5; dr /= np.linalg.norm(dr) + 1e-9; worst = max(worst, dep)
                    if np.linalg.norm(dr * dep) > np.linalg.norm(dO[s][k]): dO[s][k] = dr * dep
        if it == 0: d0 = worst
        if worst < .010: break
        for s in 'lr':
            O[s] = O[s] + dO[s] * .8; ln = np.linalg.norm(O[s], axis=1, keepdims=True); O[s] *= np.minimum(1, .12 / (ln + 1e-9)); X = O[s]
            for _ in range(2):   # 前後のコマとなめらかに
                if c['loop']: Z = X[:-1]; Z = np.maximum.reduce([np.linalg.norm(np.roll(Z, h, 0), axis=1) for h in (-1, 0, 1)])[:, None] * 0 + (np.roll(Z, 1, 0) + 2 * Z + np.roll(Z, -1, 0)) / 4; X = np.concatenate([Z, Z[:1]])
                else: X = np.concatenate([X[:1], (X[:-2] + 2 * X[1:-1] + X[2:]) / 4, X[-1:]])
            O[s] = X
        FX[name] = {s: O[s].round(4).tolist() for s in 'lr' if np.abs(O[s]).max() > .001}
    print(f'{name:12s} {d0 * 100:.1f} -> {worst * 100:.1f} cm  補正最大 {max(np.linalg.norm(O[s], axis=1).max() for s in "lr") * 100:.1f} cm', flush=True); json.dump({k: v for k, v in FX.items() if k != '_'}, open(fn, 'w'))
