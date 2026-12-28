"""動きの検査: 全クリップの 接地ずれ / 床へのめり込み / 手足の体への突き抜け / 関節の急な跳び / つなぎ目。
python motion_qc.py [clip,..] [--json out.json] [--who ume]     数字は cm と度。基準を越えた物に * を付ける"""
import sys, json, numpy as np
from scipy.spatial import cKDTree
import anims as AN
from human import BONES, BI
J = AN.J; A = np.array
FREE = ('swim', 'knockdown', 'getup', 'roll', 'sleep', 'drive', 'ride_scooter', 'ride_bike', 'ride_horse', 'jump', 'fall', 'mantle')   # 足で立っていない物は接地を見ない
LIM = dict(slip=1.5, sink=1.0, pen=1.5, legs=3., jerk=20., spd=1500., seam=1.0, seamv=8.)
QUICK = ('run', 'sprint', 'run_mad', 'trot_old', 'jump', 'land', 'roll', 'punch1', 'punch2', 'kick', 'swing', 'swing2h', 'throw', 'hit', 'knockdown', 'fire', 'taiso', 'dance')   # もともと速い動き
def lim(n, k): return {'jerk': 55., 'spd': 2600., 'seamv': 30.}.get(k, LIM[k]) if n in QUICK else LIM[k]
FL = J['foot_l']; BL = J['ball_l']
PTS = {'heel': ('foot_', A([0, -FL[1], -.035])), 'ball': ('ball_', A([0, -BL[1], 0.])), 'toe': ('ball_', A([0, -BL[1], .05]))}
def sole(R, X, s): return {k: X[b + s] + R[b + s] @ o for k, (b, o) in PTS.items()}
def ang(Ra, Rb): return np.degrees(np.arccos(np.clip((np.trace(Ra.T @ Rb) - 1) / 2, -1, 1)))
def rotv(Ra, Rb):
    q = AN.quat(Ra.T @ Rb); q = q * (1 if q[3] >= 0 else -1); n = np.linalg.norm(q[:3]); return np.degrees(2 * np.arctan2(n, q[3])) * q[:3] / (n + 1e-12)
def spans(c):
    out = []; i = 0
    while i < len(c):
        if c[i]:
            j = i
            while j + 1 < len(c) and c[j + 1]: j += 1
            out.append((i, j)); i = j + 1
        else: i += 1
    return out
_M = {}
def groups(who):
    if who not in _M:
        m = AN.rawmesh(who); W = m['W']; g = lambda *p: W[:, [i for i, b in enumerate(BONES) if b.startswith(p)]].sum(1); arm = {s: W[:, [i for i, b in enumerate(BONES) if b.endswith('_' + s) and b.startswith(('hand', 'lowerarm', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1) for s in 'lr'}; leg = {s: W[:, [BI['calf_' + s], BI['foot_' + s], BI['ball_' + s]]].sum(1) for s in 'lr'}
        tr = g('pelvis', 'spine', 'neck', 'head', 'thigh'); _M[who] = m, {s: np.where(arm[s] > .95)[0][::4] for s in 'lr'}, {s: np.where(leg[s] > .95)[0][::3] for s in 'lr'}, np.where((tr > .85) & (g('upperarm', 'clavicle') < .05))[0]
    return _M[who]
def depth(P, Q, N):
    d, i = cKDTree(Q).query(P, k=5, distance_upper_bound=.07); ok = np.isfinite(d).all(1)
    if not ok.any(): return 0.
    s = ((P[ok][:, None] - Q[i[ok]]) * N[i[ok]]).sum(2); dd = np.sort(np.where((s < -.5 * d[ok]).all(1), -s.max(1), 0))[::-1]; return float(dd[min(len(dd) - 1, 3)])   # 数点の外れ値は除く
def test(name, fr=None, T=None, who='ume', c=None):
    c = c or AN.CL[name]
    if fr is None: T, fr = AN.sample(name)
    n = len(fr); dt = c['dur'] / (n - 1); sp = float(c['speed']()) if c.get('speed') else 0.; o = {}
    # 接地
    if name not in FREE:
        sl, sk = 0., 0.
        for s in 'lr':
            Q = [sole(R, X, s) for R, X, _ in fr]
            P = A([[q[k] for k in PTS] for q in Q]); sk = max(sk, -P[:, :, 1].min()); on = P[:, :, 1] < .006; W = P + A([0, 0, 1.]) * sp * np.arange(n)[:, None, None] * dt; path = 0.   # 接地点のうち一番動いていない点の道のり（かかと上げ・つま先の軸回転は滑りに数えない）
            for i in range(n - 1):
                b = on[i] & on[i + 1]; path = path + np.linalg.norm((W[i + 1] - W[i])[b][:, [0, 2]], axis=1).min() if b.any() else 0.; sl = max(sl, path)
        o['slip'], o['sink'] = sl * 100, sk * 100
    # 突き抜け（実際の服の形で）
    m, ar, lg, tr = groups(who); pen = 0.; at = 0; legp = 0.
    for i in range(0, n - (1 if c['loop'] else 0), max(1, n // 14)):
        v, nn, _ = AN.pose(m, fr[i][2], fr[i][1], name)
        for s in 'lr':
            d = depth(v[ar[s]], v[tr], nn[tr])
            if d > pen: pen, at = d, i / (n - 1)
        legp = max(legp, depth(v[lg['l']], v[lg['r']], nn[lg['r']]))
    o['pen'], o['pen_at'], o['legs'] = pen * 100, at, legp * 100
    # 跳び: 1/30秒あたりの角速度の変化[度]、最大の角速度[度/秒]
    LB = [b for b in BONES if b != 'Root' and not b.startswith(('index', 'middle', 'ring', 'pinky', 'thumb'))]; V = A([[rotv(fr[i][2][b], fr[i + 1][2][b]) for b in LB] for i in range(n - 1)]); k = (1 / 30 / dt)
    if c['loop']: dV = np.roll(V, -1, 0) - V
    else: dV = V[1:] - V[:-1]
    q = np.linalg.norm(dV, axis=2) * k * k; i, j = np.unravel_index(q.argmax(), q.shape); o['jerk'], o['jerk_b'], o['jerk_at'] = float(q.max()), LB[j], (i + 1) / (n - 1); o['spd'] = float(np.linalg.norm(V, axis=2).max() / dt)
    if c['loop']:   # つなぎ目: 位置[度]と速さの差[度/フレーム]
        o['seam'] = max(ang(fr[0][2][b], fr[-1][2][b]) for b in LB) + 100 * np.linalg.norm(fr[0][1]['pelvis'] - fr[-1][1]['pelvis']); o['seamv'] = float(np.linalg.norm(V[0] - V[-1], axis=1).max() * k)
    return o
def bad(n, o): return [k for k in LIM if k in o and o[k] > lim(n, k)]
def score(n, o): return sum(max(0, o[k] / lim(n, k) - 1) for k in LIM if k in o)
def line(n, o): f = lambda k: ('%6.1f%s' % (o[k], '*' if k in LIM and o[k] > lim(n, k) else ' ')) if k in o else '     - '; return f"{n:12s}" + ''.join(f(k) for k in ('slip', 'sink', 'pen', 'legs', 'jerk', 'spd', 'seam', 'seamv')) + f"  {o['jerk_b']}@{o['jerk_at']:.2f} pen@{o['pen_at']:.2f}"
if __name__ == '__main__':
    a = sys.argv[1:]; js = a[a.index('--json') + 1] if '--json' in a else None; who = a[a.index('--who') + 1] if '--who' in a else 'ume'; L = a[0].split(',') if a and not a[0].startswith('--') else list(AN.CL); D = {}
    print('clip          ずれcm 沈みcm 貫通cm 脚同士 跳び度 角速度  継目  継目速')
    for n in L: D[n] = test(n, who=who); print(line(n, D[n]), flush=True)
    print('基準超え', sum(bool(bad(n, o)) for n, o in D.items()), '/', len(D))
    if js: json.dump(D, open(js, 'w'), indent=0)
