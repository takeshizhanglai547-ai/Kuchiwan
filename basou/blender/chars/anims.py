"""全クリップの手続きアニメ。FK/IK を numpy で解き、共通スケルトンの局所回転として書き出す。
空間: +Z前 +Y上 +X=本人の左。角度は度。(pitch前傾, yaw左向き, roll)。
python anims.py [--sheet clip,...]"""
import json, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from functools import lru_cache
import core, geo
from human import Human, BONES, BI, PAR

FPS = 30
H = Human(dict(gender=.5, age=.75, muscle=.5, weight=.5, height=.5), [], 1.60, lift=.02); J = H.J
A = np.array; n1 = lambda v: v / (np.linalg.norm(v) + 1e-12)
def Rx(a): c, s = np.cos(a), np.sin(a); return A([[1, 0, 0], [0, c, -s], [0, s, c]])
def Ry(a): c, s = np.cos(a), np.sin(a); return A([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def Rz(a): c, s = np.cos(a), np.sin(a); return A([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def E(e): p, y, r = np.radians(np.asarray(e, float)); return Ry(y) @ Rx(p) @ Rz(r)
def axis(v, a): v = n1(v); K = A([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def frame(d, n): d = n1(d); n = n1(n - d * (n @ d)); return np.stack([d, n, np.cross(d, n)], 1)
def quat(R):
    t = np.trace(R)
    if t > 0: s = np.sqrt(t + 1) * 2; q = [(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(R))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1e-12, 1 + R[i, i] - R[j, j] - R[k, k])) * 2; q = [0, 0, 0, 0]; q[i] = s / 4; q[j] = (R[j, i] + R[i, j]) / s; q[k] = (R[k, i] + R[i, k]) / s; q[3] = (R[k, j] - R[j, k]) / s
    return n1(A(q))
SHC = (J['upperarm_l'] + J['upperarm_r']) / 2; HIP = (J['thigh_l'] + J['thigh_r']) / 2; LEG = np.linalg.norm(J['calf_l'] - J['thigh_l']) + np.linalg.norm(J['foot_l'] - J['calf_l']); ARM = np.linalg.norm(J['lowerarm_l'] - J['upperarm_l']) + np.linalg.norm(J['hand_l'] - J['lowerarm_l']); ANK = J['foot_l'][1]
PALM = {}
for s in 'lr': a = J['index_01_' + s] - J['pinky_01_' + s]; b = J['middle_01_' + s] - J['hand_' + s]; q = np.cross(a, b) * (1 if s == 'r' else -1); PALM[s] = (n1(b), n1(q))   # 指方向, 手のひら法線
SGN = dict(l=1, r=-1); ADD_ = 1.

BASE = dict(pel=(0, 0, 0), prot=(0, 0, 0), spine=(3, 0, 0), neck=(4, 0, 0), head=(-4, 0, 0), sh_l=(0, 0), sh_r=(0, 0),
    f_l=(.095, 0, .0), f_r=(-.095, 0, .0), fp_l=0, fp_r=0, fy_l=8, fy_r=-8, toe_l=0, toe_r=0, kp_l=(.12, 0, 1), kp_r=(-.12, 0, 1),
    h_l=(.235, -.42, .06), h_r=(-.235, -.42, .06), ep_l=(.55, -.1, -1), ep_r=(-.55, -.1, -1), hs_l=1., hs_r=1., g_l=.28, g_r=.28, th_l=.3, th_r=.3, hf_l=(0, 0, 0), hf_r=(0, 0, 0), hn_l=(0, 0, 0), hn_r=(0, 0, 0), pt_l=0., pt_r=0.)   # pt: 人差し指だけ伸ばす
# h_*: 手首の目標。hs=1 胸空間(肩中心) / 0 = 世界(足元原点) の混合。hf: 指方向(0=前腕の向き), hn: 手のひら法線(0=内向き)

def two(a, t, l1, l2, pole, soft=0.):
    d = t - a; D = np.linalg.norm(d); L_ = l1 + l2; e0 = L_ * (.985 - soft)
    if soft and D > e0: D = e0 + soft * L_ * np.tanh((D - e0) / (soft * L_))   # 伸び切りの手前でやわらかく止める（ひじの固まりを防ぐ）
    D = np.clip(D, abs(l1 - l2) + .01, (l1 + l2) * .998); u = n1(d); x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = np.sqrt(max(0, l1 * l1 - x * x)); p = pole - u * (pole @ u); p = n1(p); m = a + u * x + p * h; return m, a + u * D, n1(np.cross(u, p))

REST = {}
for s in 'lr':
    for k, (a, b, c, pole) in dict(arm=('upperarm_', 'lowerarm_', 'hand_', None), leg=('thigh_', 'calf_', 'foot_', A([0, 0, 1.]))).items():
        a, b, c = J[a + s], J[b + s], J[c + s]; u = n1(c - a); off = (b - a) - u * ((b - a) @ u); p = n1(off) if pole is None else n1(pole - u * (pole @ u)); REST[k + s] = (b - a, c - b, n1(np.cross(u, p)))

def mixdir(v, dflt, lo=.7):
    """向きの指定 v。長さ 0=おまかせ(dflt)、lo 以上=指定どおり。その間はなめらかに混ぜる（切り替わりの反転を防ぐ）"""
    L = np.linalg.norm(v); w = min(1., L / lo); w = w * w * (3 - 2 * w)
    if L < 1e-6: return dflt
    q = (v / L) * w + dflt * (1 - w); return n1(q) if np.linalg.norm(q) > .08 else dflt
def solve(p, tw0=None):
    """params → {bone: 世界回転}, 位置, 局所回転。tw0: 前のコマの前腕ひねり（±180度の飛びを防ぐ）"""
    P = {**BASE, **p}; R, X = {}, {}; R['Root'] = np.eye(3); X['Root'] = np.zeros(3); Rp = E(P['prot']); R['pelvis'] = Rp
    X['pelvis'] = HIP + A(P['pel'], float) + Rp @ (J['pelvis'] - HIP)
    sp = A(P['spine'], float) / 3; par = 'pelvis'
    for i, b in enumerate(('spine_01', 'spine_02', 'spine_03')): R[b] = R[par] @ E(sp); X[b] = X[par] + R[par] @ (J[b] - J[par]); par = b
    R['neck_01'] = R['spine_03'] @ E(P['neck']); X['neck_01'] = X['spine_03'] + R['spine_03'] @ (J['neck_01'] - J['spine_03']); R['head'] = R['neck_01'] @ E(P['head']); X['head'] = X['neck_01'] + R['neck_01'] @ (J['head'] - J['neck_01'])
    Rc = R['spine_03']; C0 = X['spine_03'] + Rc @ (SHC - J['spine_03'])
    for s in 'lr':
        g = SGN[s]; up, fw = P['sh_' + s]; cl = 'clavicle_' + s; R[cl] = Rc @ Rz(np.radians(up) * g) @ Ry(-np.radians(fw) * g); X[cl] = X['spine_03'] + Rc @ (J[cl] - J['spine_03']); ua, la, ha = 'upperarm_' + s, 'lowerarm_' + s, 'hand_' + s; X[ua] = X[cl] + R[cl] @ (J[ua] - J[cl])
        w = float(P['hs_' + s]); v = A(P['h_' + s], float); t = (C0 + Rc @ v) * w + v * (1 - w) + A(P.get('o_' + s, (0, 0, 0)), float); Q = Rc if w > .5 else np.eye(3); pole = Q @ A(P['ep_' + s], float)
        r1, r2, n0 = REST['arm' + s]; m, e, n = two(X[ua], t, np.linalg.norm(r1), np.linalg.norm(r2), pole, .07); R[ua] = frame(m - X[ua], n) @ frame(r1, n0).T; X[la] = m; X[ha] = e; f = frame(e - m, n) @ frame(r2, n0).T
        hf = A(P['hf_' + s], float); hn = A(P['hn_' + s], float); fd = mixdir(Q @ hf, n1(e - m)); pn = mixdir(Q @ hn, Rc @ n1(A([-g, 0, -.55]))); pn = pn - fd * (pn @ fd)
        if np.linalg.norm(pn) < .05: pn = np.cross(fd, [0, 1., 0])
        f0, p0 = PALM[s]; Rh = frame(fd, pn) @ frame(f0, p0).T; R[ha] = Rh
        # 前腕のひねり配分
        rel = f.T @ Rh; ax = n1(r2); q = quat(rel); tw = 2 * np.arctan2(q[:3] @ ax, q[3]); tw = (tw + np.pi) % (2 * np.pi) - np.pi; tw += 0 if tw0 is None else 2 * np.pi * np.round((tw0[s] - tw) / (2 * np.pi)); X['_tw' + s] = tw; R[la] = f @ axis(ax, tw * .62); R[ua] = R[ua] @ axis(n1(r1), tw * .34)
        cu, tc = float(P['g_' + s]), float(P['th_' + s])
        lo = 1 - np.clip(cu, 0, 1); pt = float(P['pt_' + s]); tog = np.clip(.25 + cu * 2.2, 0, 1)
        for fi, k, rl in (('index', 1., -.30), ('middle', 1.0, .0), ('ring', 1.0, .16), ('pinky', 1.02, .34)):
            d0 = n1(J[f'{fi}_02_{s}'] - J[f'{fi}_01_{s}']); d1 = n1(d0 - p0 * (d0 @ p0)); ff = n1(f0 - p0 * (f0 @ p0)); off = np.arctan2(np.cross(d1, ff) @ p0, d1 @ ff) + np.radians(dict(index=-3.5, middle=-1, ring=2, pinky=5)[fi]) * (1 if s == 'l' else -1) * ADD_; add_ = axis(p0, off * tog * .92); axf = n1(np.cross(n1(add_ @ d0), p0)); q = np.clip(cu * (k + rl * lo), 0, 1.05) * (1 - pt * (fi == 'index') * .93); par_ = ha
            for j_, amt in (('01', 74), ('02', 98), ('03', 62)): b = f'{fi}_{j_}_{s}'; r_ = axis(axf, np.radians(amt * q)) if j_ != '01' else axis(axf, np.radians(amt * q)) @ add_; ax_ = axf if j_ == '01' else n1(add_.T @ axf); r_ = axis(ax_, np.radians(amt * q)) if j_ != '01' else r_; R[b] = R[par_] @ r_; X[b] = X[par_] + R[par_] @ (J[b] - J[par_]); par_ = b
        par_ = ha; tb = J[f'thumb_01_{s}']; tgt = (J[f'index_01_{s}'] * .55 + J[f'middle_01_{s}'] * .45) + p0 * (.020 + .020 * tc); at = n1(np.cross(J[f'thumb_03_{s}'] - tb, tgt - tb)); a2 = n1(np.cross(J[f'thumb_03_{s}'] - J[f'thumb_02_{s}'], (J[f'index_01_{s}'] - J[f'thumb_02_{s}']) + p0 * .02))
        for j_, amt in (('01', 34), ('02', 30), ('03', 48)): b = f'thumb_{j_}_{s}'; R[b] = R[par_] @ axis(at if j_ == '01' else a2, np.radians(amt * tc)); X[b] = X[par_] + R[par_] @ (J[b] - J[par_]); par_ = b
        # 脚: f_* は接地点（足首直下・床からの高さ）
        th, ca, fo, ba = 'thigh_' + s, 'calf_' + s, 'foot_' + s, 'ball_' + s; X[th] = X['pelvis'] + Rp @ (J[th] - J['pelvis']); fr = Ry(np.radians(P['fy_' + s])) @ Rx(np.radians(P['fp_' + s])); fv = A(P['f_' + s], float); pi = np.radians(P['fp_' + s]); t = A([fv[0], fv[1] + ANK, fv[2]])
        if pi > 0: L = J[ba][2] - J[fo][2]; bh = J[ba][1]; o = fr @ (J[fo] - J[ba]); yw = Ry(np.radians(P['fy_' + s])); t = A([fv[0], fv[1], fv[2]]) + yw @ A([0, bh, L]) + o + yw @ A([0, 0, 0]); 
        elif pi < 0: heel = A([0, -ANK, -.035]); yw = Ry(np.radians(P['fy_' + s])); t = A([fv[0], fv[1], fv[2]]) + yw @ A([0, 0, -.035]) - fr @ heel
        X['_t' + s] = t; r1, r2, n0 = REST['leg' + s]; m, e, n = two(X[th], t, np.linalg.norm(r1), np.linalg.norm(r2), Rp @ Ry(np.radians(P['fy_' + s] * .5)) @ A(P['kp_' + s], float)); R[th] = frame(m - X[th], n) @ frame(r1, n0).T; R[ca] = frame(e - m, n) @ frame(r2, n0).T; X[ca] = m; X[fo] = e; R[fo] = fr; X[ba] = e + fr @ (J[ba] - J[fo]); R[ba] = fr @ Rx(-np.radians(max(0, P['fp_' + s]) * .9 + P['toe_' + s])) if pi > 0 or P['toe_' + s] else fr
    L = {b: (R[BONES[PAR[i]]].T @ R[b] if PAR[i] >= 0 else R[b]) for i, b in enumerate(BONES)}; return R, X, L

# 服を垂らすときの立ち姿（腕は袖のぶんだけ体から離す）
DRAPE = dict(f_l=(.095, 0, .02), f_r=(-.095, 0, -.0), fy_l=9, fy_r=-10, pel=(0, -.006, 0), h_l=(.275, -.44, .055), h_r=(-.275, -.44, .055), ep_l=(.35, -.1, -1), ep_r=(-.35, -.1, -1))
# ---------- 補間
S = lambda x: np.sin(2 * np.pi * x); Cc = lambda x: np.cos(2 * np.pi * x)
def ease(t, a, b): x = np.clip((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def keys(kf, t, loop=False):
    """kf=[(時刻, dict)]。省略項目は直前のキーを引き継ぐ。単調な3次補間"""
    ts = [k[0] for k in kf]; full = []; cur = {}
    for _, d in kf: cur = {**cur, **d}; full.append(cur)
    names = set().union(*[f.keys() for f in full]); out = {}
    for n in names:
        V = A([np.atleast_1d(A(f.get(n, full[-1].get(n, BASE[n]) if n not in full[0] else 0) if n in f else BASE[n], float)) for f in full]); T = A(ts, float)
        if t <= T[0]: v = V[0]
        elif t >= T[-1]: v = V[-1]
        else:
            i = np.searchsorted(T, t, 'right') - 1; h = T[i + 1] - T[i]; x = (t - T[i]) / h
            def m(k):
                if k == 0 or k == len(T) - 1: return np.zeros_like(V[0])
                a, b = (V[k] - V[k - 1]) / (T[k] - T[k - 1]), (V[k + 1] - V[k]) / (T[k + 1] - T[k]); r = np.where(a * b > 0, 2 * a * b / (a + b + 1e-12), 0); return r
            x2, x3 = x * x, x ** 3; v = V[i] * (2 * x3 - 3 * x2 + 1) + V[i + 1] * (3 * x2 - 2 * x3) + m(i) * h * (x3 - 2 * x2 + x) + m(i + 1) * h * (x3 - x2)
        out[n] = float(v[0]) if len(v) == 1 else tuple(v)
    return out
def add(p, **k):
    q = dict(p)
    for n, v in k.items(): b = q.get(n, BASE[n]); q[n] = tuple(A(b, float) + A(v, float)) if np.ndim(b) else b + v
    return q
def noise1(t, s, per): return sum(np.sin(2 * np.pi * (t / per * k) + s * k * 1.7) / k for k in (1, 2, 3)) / 1.8

# ---------- 歩行。足の軌道 foot() は src/chars/pose.js と同じ式。実行時は速度に合わせて歩幅だけを変えるので、どの速さでも足が滑らない
# duty 接地の割合, stride 接地中に体が進む距離[m], z0 接地域の前後ずれ, width 足の開き, yaw 爪先の開き, heel/toe 着地と蹴り出しの角度, ho かかとが上がり始める所,
# lift 運び足の高さ, kick 蹴り上げ(後ろ), drive 膝の引き上げ(前), kp 蹴り上げ時の爪先角, knee 膝の開き
GP = dict(duty=.62, stride=.8, z0=-.05, width=.07, yaw=6, heel=20, toe=38, ho=.5, lift=.05, kick=0., drive=0., kp=0., knee=.12)
es = lambda x: (lambda q: q * q * (3 - 2 * q))(min(1., max(0., x)))
def foot(u, g):
    """位相 u(0=かかと接地)→ 基準点の前後 z・高さ y・足の角度[度]。接地中は等速、離れる/着く瞬間の速さも地面に合わせる"""
    D, S_ = g['duty'], g['stride']; u = u % 1.
    if u < D: k = u / D; return S_ * (.5 - k) + g['z0'], 0., -g['heel'] * (1 - es(k / .22)) + g['toe'] * es((k - g['ho']) / (1 - g['ho']))
    k = (u - D) / (1 - D); m = -S_ * (1 - D) / D; z = S_ * (es(k) - .5) + m * (2 * k ** 3 - 3 * k * k + k); b = np.sin(np.pi * min(1, k / .66)) ** 2 if k < .66 else 0.; d = np.sin(np.pi * max(0, (k - .30) / .70)) ** 2 if k > .30 else 0.
    return z + g['z0'], g['lift'] * (4 * k * (1 - k)) ** 1.2 + g['kick'] * b + g['drive'] * d, g['toe'] * (1 - es(k / .5)) - g['heel'] * es((k - .55) / .45) + g['kp'] * b
def gait(t, G_, bob=.018, crouch=.012, sway=.018, lean=4, hip_yaw=6, hip_roll=3, arm=.20, arm_bend=.03, armw=.225, head=0, arm_y=-.40, elbow=(.5, -.1, -1), fist=.3, spine_yaw=None, run=False, tilt=0., lag=.03, armz=.05):
    """t∈[0,1): 左足の接地が t=0。体は原点で前進しない。速度 = stride/duty/周期"""
    g_ = {**GP, **G_}; D = g_['duty']; p = {}
    for s, o in (('l', 0), ('r', .5)): g = SGN[s]; z, y, fp = foot(t + o, g_); p['f_' + s] = (g * g_['width'], y, z); p['fp_' + s] = fp; p['fy_' + s] = g * g_['yaw']; p['kp_' + s] = (g * g_['knee'], 0, 1)
    m = t - D / 2; p['pel'] = (sway * Cc(m), -crouch + bob * Cc(2 * m) * (-1 if run else 1), .010 * S(2 * m)); p['prot'] = (lean * .45, -hip_yaw * Cc(t - .02), hip_roll * Cc(m)); sy = hip_yaw * 1.9 if spine_yaw is None else spine_yaw
    p['spine'] = (lean * .8 + 1.2 * Cc(2 * t), sy * Cc(t - lag), -hip_roll * 1.5 * Cc(m) - tilt * Cc(m)); p['neck'] = (2 - lean * .2, -sy * .45 * Cc(t - lag), tilt * .4 * Cc(m)); p['head'] = (-lean * .9 + head - .8 * Cc(2 * t - .1), -sy * .40 * Cc(t - lag), hip_roll * .5 * Cc(m) + tilt * .4 * Cc(m))
    for s, o in (('l', .5), ('r', 0)): c = Cc(t + o - lag); g = SGN[s]; m_ = np.sqrt(c * c + .06) - .06 ** .5 * (1 - c * c); f = (m_ + c) / 2; r = (m_ - c) / 2; p['h_' + s] = (g * (armw - .035 * f + .012 * r), arm_y + m_ * .035 + f * arm_bend * 2, armz + arm * c); p['ep_' + s] = (g * elbow[0], elbow[1], elbow[2]); p['g_' + s] = fist; p['sh_' + s] = (1.5 * f, 5 * c)
    return p

def limp(p): return p
CL = {}
def clip(name, dur, loop=True, **meta):
    def d(fn): CL[name] = dict(dur=dur, loop=loop, fn=fn, **meta); return fn
    return d
br = lambda t, a=1: dict(spine=(.9 * a * S(t), 0, 0), sh_l=(1.2 * a * S(t), 0), sh_r=(1.2 * a * S(t), 0), h_l=(0, .004 * a * S(t), 0), h_r=(0, .004 * a * S(t), 0))

ST = dict(f_l=(.10, 0, .02), f_r=(-.10, 0, -.02), fy_l=10, fy_r=-12)
# 立ち姿: 片足に重心を乗せ(CT)、ゆっくり揺れて呼吸する。手の置き場だけを変えた物を人ごとに使い分ける（character.js の STAND）
CT = dict(ST, pel=(.026, -.014, .004), prot=(0, 5, 3.2), spine=(3, -3, -4.6), f_l=(.088, 0, .012), f_r=(-.125, 0, .055), fy_l=8, fy_r=-24, kp_r=(-.30, 0, 1), head=(-3, -4, 1.6))
def rest_(p, t, a=1.):
    p = add(p, **br(t * 2, a)); return add(p, pel=(.007 * S(t), -.0015 * S(2 * t), .003 * S(t + .3)), prot=(0, 1.2 * S(t), .8 * S(t)), spine=(0, -1.0 * S(t), -1.2 * S(t)), head=(1.2 * S(t + .2), 4.5 * S(t + .1), .6 * S(t)))
@clip('idle', 4.0)
def _(t): return add(rest_({**CT, 'h_l': (.205, -.435, .030), 'h_r': (-.212, -.415, .075), 'ep_l': (.30, -.1, -1), 'ep_r': (-.38, -.1, -1), 'g_l': .36, 'g_r': .42, 'th_l': .4, 'th_r': .45}, t), h_l=(0, 0, .008 * S(t + .1)), h_r=(0, 0, .010 * S(t + .3)))
@clip('idle_back', 4.6)
def _(t): return rest_({**CT, 'spine': (6, -3, -4), 'head': (-7, -4, 1), 'h_l': (.050, -.375, -.175), 'h_r': (-.035, -.405, -.195), 'ep_l': (1, .1, -.6), 'ep_r': (-1, .1, -.6), 'hf_l': (-.75, -.65, 0), 'hf_r': (.75, -.65, 0), 'hn_l': (0, 0, -1), 'hn_r': (0, 0, -1), 'g_l': .55, 'g_r': .35, 'th_l': .6, 'sh_l': (0, -5), 'sh_r': (0, -5)}, t)
@clip('idle_hip', 4.4)
def _(t): return rest_({**CT, 'h_l': (.205, -.435, .030), 'ep_l': (.30, -.1, -1), 'g_l': .36, 'th_l': .4, 'h_r': (-.205, -.355, .010), 'ep_r': (-1, .1, -.35), 'hf_r': (.45, -.45, .85), 'hn_r': (.75, -.1, -.45), 'g_r': .30, 'th_r': 0., 'sh_r': (3, -3)}, t)
@clip('idle_hips', 4.8)
def _(t): return rest_({**CT, 'spine': (0, -3, -3), 'h_l': (.205, -.355, .000), 'ep_l': (1, .1, -.45), 'hf_l': (-.45, -.45, .85), 'hn_l': (-.75, -.1, -.45), 'g_l': .3, 'th_l': 0., 'h_r': (-.205, -.355, .010), 'ep_r': (-1, .1, -.45), 'hf_r': (.45, -.45, .85), 'hn_r': (.75, -.1, -.45), 'g_r': .30, 'th_r': 0., 'sh_l': (3, -3), 'sh_r': (3, -3)}, t)
@clip('idle_fold', 4.6)
def _(t): return rest_({**CT, 'spine': (0, -3, -4), 'h_l': (-.075, -.185, .235), 'ep_l': (1, -.55, .15), 'hf_l': (-1, .22, .05), 'hn_l': (.05, .1, -1), 'g_l': .22, 'th_l': .2, 'h_r': (.070, -.225, .200), 'ep_r': (-1, -.55, .15), 'hf_r': (1, .10, -.05), 'hn_r': (-.05, .1, -1), 'g_r': .3, 'th_r': .3, 'sh_l': (2, 5), 'sh_r': (2, 5)}, t)
@clip('idle_front', 4.2)
def _(t): return rest_({**CT, 'h_l': (.075, -.385, .185), 'ep_l': (.9, -.3, -.5), 'hf_l': (-.80, -.62, .10), 'hn_l': (-.05, .1, -1), 'g_l': .32, 'th_l': .3, 'h_r': (-.075, -.375, .205), 'ep_r': (-.9, -.3, -.5), 'hf_r': (.80, -.62, .08), 'hn_r': (.05, .1, -1), 'g_r': .30, 'th_r': .3, 'sh_l': (0, 3), 'sh_r': (0, 3)}, t)
@clip('idle2', 5.0)
def _(t):   # 腰に手を当てて腰を伸ばす
    base = {**ST, 'pel': (0, -.01, 0)}; back = dict(h_l=(.20, -.36, -.13), h_r=(-.20, -.36, -.13), ep_l=(1, .1, -.5), ep_r=(-1, .1, -.5), hf_l=(-.5, -.8, -.1), hf_r=(.5, -.8, -.1), hn_l=(-.2, 0, 1), hn_r=(.2, 0, 1)); p = keys([(0, base), (.18, back), (.34, dict(spine=(-13, 0, 0), prot=(-5, 0, 0), pel=(0, -.012, .035), neck=(-6, 0, 0), head=(-10, 0, 0))), (.52, dict(spine=(-14, 3, 3), head=(-12, 6, 0))), (.68, dict(spine=(5, 0, 0), prot=(2, 0, 0), pel=(0, -.012, 0), neck=(4, 0, 0), head=(0, -4, 0))), (1, {**{k: BASE[k] for k in back}, **base, 'spine': BASE['spine'], 'prot': BASE['prot'], 'neck': BASE['neck'], 'head': BASE['head']})], t); return add(p, **br(t * 2, .7))
@clip('talk', 3.2)
def _(t): k = np.clip(.5 + .6 * S(t) + .2 * S(3 * t), 0, 1); p = {**ST, 'h_r': (-.20 + .02 * S(2 * t), -.25 + .07 * S(3 * t) * k, .24 + .05 * S(2 * t + .2)), 'hf_r': (.15, .35, 1), 'hn_r': (.5, .6, -.2), 'g_r': .2, 'h_l': (.19, -.31 + .03 * S(2 * t + .4), .17), 'hf_l': (-.35, .15, 1), 'hn_l': (-.6, .5, 0), 'ep_r': (-.7, -.6, -.5), 'ep_l': (.7, -.6, -.5)}; return add(p, spine=(1.5 * S(2 * t), 3 * S(t), 0), head=(3.5 * S(3 * t), 4 * S(t + .2), 2 * S(2 * t)), pel=(.008 * S(t), -.008, 0))
@clip('talk2', 3.6)
def _(t):   # 指さして説教
    a = .5 + .5 * S(t * 3); p = {**ST, 'h_r': (-.15, -.10 + .05 * a, .36 + .03 * a), 'hf_r': (.05, .15 + .25 * a, 1), 'hn_r': (.9, -.3, 0), 'g_r': .9, 'th_r': .9, 'pt_r': 1., 'h_l': (.21, -.34, -.03), 'ep_l': (1, .1, -.6), 'hf_l': (-.75, -.35, .45), 'hn_l': (-.3, .1, -1), 'ep_r': (-.8, -.7, -.3)}; return add(p, spine=(6 + 2 * a, -4, 0), head=(3 * a - 2, 3 * S(t), 3 * S(2 * t)), pel=(0, -.01, .01 * a))
GAITS = dict(
    walk=dict(dur=1.04, duty=.62, stride=.80, z0=-.055, width=.062, yaw=7, heel=16, toe=40, ho=.50, lift=.045),
    walk_old=dict(dur=1.0, duty=.68, stride=.40, z0=-.02, width=.085, yaw=14, heel=5, toe=20, ho=.60, lift=.024, knee=.32),
    walk_old2=dict(dur=.86, duty=.62, stride=.66, z0=-.035, width=.080, yaw=13, heel=13, toe=32, ho=.52, lift=.038, knee=.30),
    trot_old=dict(dur=.46, duty=.38, stride=.60, z0=-.045, width=.070, yaw=12, heel=6, toe=38, ho=.38, lift=.055, kick=.075, drive=.03, kp=22, knee=.34),
    run=dict(dur=.66, duty=.33, stride=.80, z0=-.07, width=.050, yaw=5, heel=9, toe=50, ho=.34, lift=.060, kick=.22, drive=.06, kp=42, knee=.10),
    sprint=dict(dur=.54, duty=.265, stride=.84, z0=-.09, width=.045, yaw=4, heel=2, toe=56, ho=.24, lift=.075, kick=.30, drive=.16, kp=52, knee=.10),
    run_mad=dict(dur=.37, duty=.25, stride=.86, z0=-.08, width=.052, yaw=9, heel=0, toe=52, ho=.16, lift=.07, kick=.22, drive=.24, kp=46, knee=.34),
    crouch_walk=dict(dur=.96, duty=.62, stride=.46, z0=-.04, width=.115, yaw=11, heel=4, toe=30, ho=.5, lift=.05, knee=.3),
    carry_walk=dict(dur=1.0, duty=.64, stride=.58, z0=-.03, width=.085, yaw=9, heel=8, toe=25, ho=.55, lift=.035, knee=.18))
gv = lambda n: (lambda g: g['stride'] / g['duty'] / g['dur'])(GAITS[n])
def gclip(n): return clip(n, GAITS[n]['dur'], speed=lambda: gv(n), gait=GAITS[n])
@gclip('walk')
def _(t): return gait(t, GAITS['walk'], bob=.017, crouch=.020, sway=.017, lean=3.5, hip_yaw=6, hip_roll=3, arm=.19, arm_bend=.035, armw=.255)
@gclip('walk_old')
def _(t):   # 前かがみのすり足。片手は腰の後ろ
    p = gait(t, GAITS['walk_old'], bob=.007, crouch=.035, sway=.028, lean=17, hip_yaw=4, hip_roll=3, arm=.07, spine_yaw=6, arm_y=-.36, tilt=2.5); p['h_l'] = (.05, -.33, -.155); p['ep_l'] = (1, -.05, -.45); p['hf_l'] = (-1, .1, -.1); p['hn_l'] = (0, 0, -1); p['g_l'] = .45; p['h_r'] = (-.20, -.36, .15 + .055 * Cc(t - .04)); return add(p, head=(-9 + 1.5 * S(2 * t), 0, 0), neck=(3, 0, 0))
@gclip('walk_old2')
def _(t):   # 年寄りの普段の歩き: 腰は落とし気味、左右に揺れ、腕は後ろ寄りに小さく振る
    return add(gait(t, GAITS['walk_old2'], bob=.013, crouch=.030, sway=.027, lean=13, hip_yaw=6, hip_roll=3.5, arm=.15, arm_bend=.05, armw=.285, arm_y=-.365, armz=.02, elbow=(.75, -.2, -.9), fist=.4, spine_yaw=8, tilt=3), head=(-6, 0, 0), neck=(3, 0, 0))
@gclip('trot_old')
def _(t):   # せかせか小走り: がに股の小刻み、背は丸く、胸の前で腕を小さく振る
    p = gait(t, GAITS['trot_old'], bob=.020, crouch=.050, sway=.022, lean=21, hip_yaw=8, hip_roll=5, arm=.13, arm_bend=.05, armw=.215, arm_y=-.235, armz=.13, elbow=(.95, -.55, -.75), fist=.62, spine_yaw=17, run=True, tilt=4)
    for s in 'lr': g = SGN[s]; p['hn_' + s] = (-g, -.25, 0); p['hf_' + s] = (-g * .25, .25, 1)
    return add(p, head=(-9 + 3 * S(2 * t + .1), 0, 0), neck=(7, 0, 0), sh_l=(5, 0), sh_r=(5, 0))
def pump(p, t, up=.75, dn=-.5):
    """手刀・こぶしの大振り: 前では指先が上、後ろでは下"""
    for s, o in (('l', .5), ('r', 0)): c = Cc(t + o - .03); g = SGN[s]; k = .5 + .5 * c; p['hn_' + s] = (-g, 0, 0); p['hf_' + s] = (-g * .10 * k, dn + (up - dn) * k, .35 + .45 * k)
    return p
@gclip('run')
def _(t): return pump(gait(t, GAITS['run'], bob=.030, crouch=.050, sway=.008, lean=11, hip_yaw=9, hip_roll=5, arm=.23, arm_bend=.09, armw=.205, arm_y=-.235, elbow=(.45, -.75, -.7), fist=.72, spine_yaw=20, run=True), t, .55, -.15)
@gclip('sprint')
def _(t): return add(pump(gait(t, GAITS['sprint'], bob=.034, crouch=.065, sway=.008, lean=17, hip_yaw=12, hip_roll=6, arm=.32, arm_bend=.13, armw=.200, arm_y=-.215, elbow=(.45, -.8, -.6), fist=.55, spine_yaw=26, run=True), t, .8, -.5), head=(-3, 0, 0))
@gclip('run_mad')
def _(t):   # 婆の全力疾走: 膝を胸まで、腕は手刀で大振り、顎を突き出す
    p = pump(gait(t, GAITS['run_mad'], bob=.042, crouch=.070, sway=.016, lean=25, hip_yaw=17, hip_roll=9, arm=.40, arm_bend=.17, armw=.215, arm_y=-.20, elbow=(.60, -.8, -.6), fist=.02, run=True, spine_yaw=33, tilt=5), t, .95, -.75)
    for s in 'lr': p['th_' + s] = 0.
    return add(p, neck=(12, 0, 0), head=(-15 + 5 * S(2 * t), 0, 6 * S(t)), sh_l=(9, 0), sh_r=(9, 0))
AIR = dict(pel=(0, .02, 0), f_l=(.09, .20, .12), f_r=(-.09, .10, -.10), fp_l=25, fp_r=40, h_l=(.42, -.12, .08), h_r=(-.42, -.12, .08), ep_l=(.5, -.8, -.5), ep_r=(-.5, -.8, -.5), spine=(6, 0, 0), g_l=.1, g_r=.1)
@clip('jump', .55, False)
def _(t): return keys([(0, dict(pel=(0, -.01, 0), **{k: BASE[k] for k in ('h_l', 'h_r', 'f_l', 'f_r', 'fp_l', 'fp_r')})), (.28, dict(pel=(0, -.17, -.03), spine=(24, 0, 0), h_l=(.24, -.36, -.22), h_r=(-.24, -.36, -.22), fp_l=8, fp_r=8, head=(-18, 0, 0))), (.55, dict(pel=(0, .045, .02), spine=(-3, 0, 0), h_l=(.25, .10, .26), h_r=(-.25, .10, .26), fp_l=42, fp_r=42, head=(-6, 0, 0))), (1, {**AIR, 'head': (0, 0, 0)})], t)
@clip('fall', .9)
def _(t): p = dict(AIR); a = S(2 * t); return add(p, h_l=(.03 * a, .10 * S(t * 2 + .25), .06 * a), h_r=(-.03 * a, .10 * S(t * 2 + .6), -.06 * a), f_l=(0, .04 * S(t), .06 * S(t)), f_r=(0, -.04 * S(t), -.06 * S(t)), spine=(8, 5 * S(t), 0), head=(8, 0, 0))
@clip('land', .5, False)
def _(t): return keys([(0, dict(pel=(0, -.03, 0), spine=(8, 0, 0), h_l=(.38, -.2, .08), h_r=(-.38, -.2, .08), f_l=(.12, 0, .06), f_r=(-.12, 0, -.05))), (.26, dict(pel=(0, -.21, -.05), spine=(34, 0, 0), prot=(12, 0, 0), head=(-26, 0, 0), h_l=(.30, -.40, .16), h_r=(-.30, -.40, .16))), (1, dict(BASE, f_l=(.10, 0, .02), f_r=(-.10, 0, -.02), pel=(0, -.008, 0)))], t)
@clip('roll', .85, False, speed=lambda: 0)
def _(t):   # 前転
    a = 360 * ease(t, .10, .86); b = np.sin(np.pi * ease(t, .05, .92)); r = np.radians(a); y = -.50 * b ** .7; p = dict(prot=(a, 0, 0), pel=(0, y, 0), spine=(3 + 62 * b, 0, 0), neck=(4 + 30 * b, 0, 0), head=(-4 + 26 * b, 0, 0)); Rr = E((a, 0, 0)); hip = HIP + A([0, y, 0])
    for s in 'lr':
        g = SGN[s]; tuck = hip + Rr @ A([g * .09, -.30, .20]); st = A([g * .10, ANK, .02 * g]); w = ease(b, .12, .6); q = st * (1 - w) + tuck * w; p['f_' + s] = (q[0], q[1] - ANK, q[2]); p['fp_' + s] = 0; p['h_' + s] = tuple(A([g * .22, -.42, .06]) * (1 - w) + A([g * .21, -.13, .42]) * w); p['kp_' + s] = tuple(A([g * .12, 0, 1]))
    p['_fr'] = a * 1.0; return p
CR = dict(pel=(0, -.30, -.10), prot=(18, 0, 0), spine=(30, 0, 0), neck=(-4, 0, 0), head=(-26, 0, 0), f_l=(.13, 0, .10), f_r=(-.13, 0, -.12), fp_r=22, h_l=(.17, -.30, .22), h_r=(-.17, -.30, .22), ep_l=(.8, -.6, -.5), ep_r=(-.8, -.6, -.5), kp_l=(.3, 0, 1), kp_r=(-.3, 0, 1), g_l=.5, g_r=.5)
@clip('crouch_idle', 3.0)
def _(t): return add(CR, pel=(0, .008 * S(t), 0), head=(0, 9 * S(t), 0), spine=(1.5 * S(t + .1), 0, 0))
@gclip('crouch_walk')
def _(t): p = gait(t, GAITS['crouch_walk'], bob=.014, crouch=.27, sway=.03, lean=40, arm=.06); p['pel'] = tuple(A(p['pel']) + [0, 0, -.09]); p.update(h_l=(.17, -.30 + .02 * S(2 * t), .21), h_r=(-.17, -.30 + .02 * S(2 * t + .5), .21), ep_l=(.8, -.6, -.5), ep_r=(-.8, -.6, -.5), g_l=.5, g_r=.5); return add(p, head=(-6, 0, 0))
def face(p, **w):
    """世界向きで書いた手の目標・指の向き・ひじの向きを、その姿勢の胸の座標へ直す（腰を大きく回しても拳が正面へ出る）"""
    R = E(p['prot']) @ np.linalg.matrix_power(E(A(p['spine'], float) / 3), 3); return {**p, **{k: tuple(R.T @ A(v, float)) for k, v in w.items()}}
GU = dict(f_l=(.10, 0, .16), f_r=(-.12, 0, -.14), fy_l=-6, fy_r=-42, fp_r=10, pel=(0, -.05, .0), prot=(4, -28, 0), spine=(10, 4, 0), neck=(6, 10, 0), head=(-6, 14, 0), h_l=(.09, -.06, .30), h_r=(-.13, -.10, .19), ep_l=(.55, -1, -.2), ep_r=(-.55, -1, -.2), g_l=1, g_r=1, th_l=1, th_r=1, hf_l=(-.1, .7, .7), hf_r=(.1, .7, .6), hn_l=(-1, 0, 0), hn_r=(1, 0, 0))
@clip('punch1', .46, False)
def _(t):   # 左の突き: 左肩を引いて溜め、前足を踏み込みながら腰と肩で押し出す
    hit = face(dict(prot=(8, -44, 0), spine=(14, -18, 0), pel=(.02, -.085, .13), f_l=(.10, 0, .27), fp_r=38, neck=(4, 24, 0), head=(-14, 34, 0), sh_l=(3, 14)), h_l=(.0, .02, .66), hf_l=(0, 0, 1), hn_l=(0, -1, 0), ep_l=(.7, -.8, -.2)); hit['h_r'] = (-.13, -.08, .17)
    return keys([(0, GU), (.20, dict(prot=(4, -14, 0), spine=(6, 16, 0), pel=(0, -.085, -.035), fp_r=4, neck=(6, 4, 0), head=(-8, -6, 0), h_l=(.17, -.16, .10), sh_l=(0, -8), f_l=(.10, 0, .16))), (.46, hit), (.56, {k: v for k, v in hit.items() if k in ('prot', 'spine', 'pel', 'h_l')}), (1, {**GU, 'sh_l': (0, 0)})], t)
@clip('punch2', .58, False)
def _(t):   # 右の大振り: 腰を右へ捻って沈み、後ろ足で蹴って体ごと突っ込む
    hit = face(dict(prot=(14, 30, 0), spine=(16, 26, 0), pel=(.03, -.10, .19), f_l=(.11, 0, .30), fp_r=52, neck=(4, -20, 0), head=(-18, -32, 0), sh_r=(3, 16)), h_r=(.0, .04, .68), hf_r=(0, 0, 1), hn_r=(0, -1, 0), ep_r=(-.9, -.4, -.2)); hit['h_l'] = (.17, -.15, .12)
    return keys([(0, GU), (.25, dict(prot=(6, -50, 0), pel=(-.02, -.11, -.06), h_r=(-.27, -.15, -.04), sh_r=(2, -12), spine=(8, -16, 0), neck=(6, 26, 0), head=(-8, 36, 0), fp_r=0, h_l=(.12, -.03, .30), f_l=(.10, 0, .16))), (.41, hit), (.53, dict(prot=(16, 36, 0), spine=(20, 28, 0), pel=(.03, -.115, .20))), (1, {**GU, 'sh_r': (0, 0)})], t)
@clip('kick', .72, False)
def _(t):   # 前蹴り: 膝を胸へ引きつけ、足裏で押し込む。反動で上体が後ろ、両手は開いて釣り合いを取る
    return keys([(0, GU), (.12, dict(pel=(.03, -.09, -.02), spine=(16, 4, 0), fp_r=30)), (.27, dict(pel=(.075, -.035, -.02), prot=(-4, -8, 0), spine=(20, 0, 4), f_r=(-.09, .44, .24), fp_r=8, kp_r=(-.18, .5, 1), h_l=(.22, -.10, .24), h_r=(-.24, -.14, .16), neck=(6, 4, 0), head=(-10, 4, 0))), (.42, dict(pel=(.075, -.015, .05), prot=(-24, 16, 0), spine=(18, -6, 5), f_r=(-.03, .71, .92), fp_r=-46, kp_r=(-.12, .3, 1), h_l=(.36, -.10, .14), h_r=(-.38, -.16, -.10), neck=(8, -4, 0), head=(2, -6, 0), sh_l=(8, 0), sh_r=(8, 0))), (.50, dict(f_r=(-.03, .72, .93), pel=(.075, -.015, .07))), (.68, dict(f_r=(-.09, .36, .28), fp_r=0, prot=(-4, -4, 0), spine=(14, 0, 2), pel=(.06, -.04, .0), h_l=(.20, -.10, .26), h_r=(-.24, -.14, .14), sh_l=(2, 0), sh_r=(2, 0))), (.86, dict(f_r=(-.12, .0, -.10), fp_r=22, pel=(.0, -.09, .0), prot=(6, -24, 0), spine=(14, 3, 0))), (1, {**GU, 'kp_r': BASE['kp_r'], 'sh_l': (0, 0), 'sh_r': (0, 0)})], t)
WP = dict(f_l=(.11, 0, .10), f_r=(-.12, 0, -.10), fy_l=0, fy_r=-30, pel=(0, -.03, 0), prot=(3, -14, 0), g_r=1, th_r=1, h_r=(-.24, -.20, .22), hf_r=(.1, .6, .8), hn_r=(1, 0, -.1), ep_r=(-.7, -.8, -.3), h_l=(.22, -.32, .14))
@clip('swing', .62, False)
def _(t): return keys([(0, WP), (.30, dict(prot=(-4, -40, 0), spine=(-6, -18, 0), pel=(-.02, -.05, -.06), h_r=(-.28, .22, -.05), hf_r=(-.3, 1, -.6), ep_r=(-1, .1, -.3), head=(0, 44, 0), sh_r=(16, 0), h_l=(.18, -.14, .30))), (.50, dict(prot=(16, 26, 0), spine=(22, 28, 0), pel=(.02, -.10, .13), f_l=(.12, 0, .22), h_r=(.02, -.16, .45), hf_r=(.3, -.35, 1), ep_r=(-1, -.3, -.3), head=(-22, -20, 0), sh_r=(0, 0), h_l=(.26, -.30, -.04), fp_r=26)), (.68, dict(h_r=(.18, -.34, .26), hf_r=(.8, -.8, .3))), (1, {**WP, 'spine': BASE['spine'], 'head': BASE['head'], 'fp_r': 0})], t)
W2 = dict(f_l=(.14, 0, .12), f_r=(-.14, 0, -.12), fy_l=4, fy_r=-40, pel=(0, -.05, 0), prot=(4, -20, 0), spine=(8, 0, 0), g_l=1, g_r=1, th_l=1, th_r=1, h_r=(-.10, -.26, .26), h_l=(.02, -.18, .34), hf_r=(.7, .3, .5), hf_l=(-.7, .1, .6), hn_r=(.3, .8, -.4), hn_l=(-.3, -.8, .3), ep_r=(-1, -.5, -.3), ep_l=(1, -.6, -.3))
@clip('swing2h', .85, False)
def _(t): return keys([(0, W2), (.31, dict(prot=(-8, -26, 0), spine=(-16, -12, 0), pel=(0, -.01, -.08), h_r=(-.12, .32, .02), h_l=(-.02, .36, .12), hf_r=(.6, .4, -.2), hf_l=(-.6, .4, -.2), head=(8, 26, 0), sh_l=(16, 0), sh_r=(16, 0), f_l=(.14, .10, .20), fp_l=-8)), (.50, dict(prot=(24, 6, 0), spine=(34, 8, 0), pel=(0, -.18, .10), h_r=(-.06, -.12, .47), h_l=(.05, -.05, .52), hf_r=(.45, -.6, .7), hf_l=(-.45, -.7, .7), head=(-28, -10, 0), sh_l=(0, 0), sh_r=(0, 0), f_l=(.14, 0, .26), fp_l=0, fp_r=30)), (.64, dict(pel=(0, -.205, .10), spine=(39, 8, 0))), (1, {**W2, 'head': BASE['head'], 'fp_r': 0})], t)
@clip('throw', .75, False)
def _(t): return keys([(0, WP), (.34, dict(prot=(-8, -50, 0), spine=(-10, -22, 0), pel=(0, -.05, -.09), h_r=(-.30, .10, -.18), hf_r=(-.1, .8, -.7), hn_r=(.2, .5, 1), h_l=(.10, .02, .42), g_l=.1, head=(2, 46, 0), f_l=(.11, .10, .16), fp_l=-14, ep_r=(-.7, -.9, .2))), (.52, dict(prot=(18, 26, 0), spine=(22, 24, 0), pel=(0, -.08, .10), h_r=(-.03, .12, .46), hf_r=(0, .1, 1), hn_r=(0, -1, .2), g_r=.1, th_r=0, h_l=(.24, -.30, -.10), head=(-22, -26, 0), f_l=(.11, 0, .22), fp_l=0, fp_r=46)), (.70, dict(h_r=(.16, -.30, .28), hf_r=(.4, -.9, .3))), (1, {**WP, 'spine': BASE['spine'], 'head': BASE['head'], 'fp_r': 0, 'g_l': .28})], t)
AP = dict(f_l=(.12, 0, .08), f_r=(-.12, 0, -.10), fy_l=2, fy_r=-26, pel=(0, -.05, 0), prot=(3, -8, 0), spine=(5, 4, 0), h_r=(-.02, -.02, .44), h_l=(.045, -.045, .425), hf_r=(.0, .0, 1), hf_l=(-.55, .1, .85), hn_r=(1, .0, 0), hn_l=(-.8, .5, 0), g_r=.8, g_l=.75, th_r=.6, th_l=.7, ep_r=(-.8, -.9, 0), ep_l=(.8, -.9, 0), head=(-2, 4, 0), neck=(6, 0, 0))
@clip('aim_pistol', 2.4)
def _(t): return add(AP, h_l=(0, .004 * S(t), 0), h_r=(0, .004 * S(t), 0), spine=(.6 * S(t), 0, 0))
AR = dict(AP, prot=(4, -34, 0), spine=(8, 14, 0), h_r=(-.13, -.085, .20), h_l=(.045, -.07, .40), hf_r=(.15, .15, 1), hf_l=(-.35, .35, .85), hn_r=(.95, -.1, -.1), hn_l=(-.35, .95, 0), ep_r=(-1, -.55, -.1), ep_l=(.5, -1, 0), head=(4, 22, -9), neck=(8, 8, 0), g_l=.55, sh_r=(8, 6), fy_l=6, fy_r=-48)
@clip('aim_rifle', 2.4)
def _(t): return add(AR, h_l=(0, .004 * S(t), 0), h_r=(0, .004 * S(t), 0), spine=(.5 * S(t), 0, 0))
@clip('fire', .32, False)
def _(t): k = np.interp(t, [0, .14, .4, 1], [0, 1, .45, 0]); return add(AR, h_r=(0, .018 * k, -.045 * k), h_l=(0, .022 * k, -.045 * k), spine=(-6 * k, -3 * k, 0), head=(-3 * k, 0, 0), sh_r=(4 * k, -6 * k), pel=(0, 0, -.015 * k))
@clip('reload', 1.6, False)
def _(t): return keys([(0, AR), (.15, dict(h_r=(-.12, -.20, .22), h_l=(.03, -.16, .34), hf_r=(.2, .4, 1), head=(16, 8, 0))), (.34, dict(h_l=(.16, -.42, .10), g_l=.6, hf_l=(-.3, -.8, .3))), (.55, dict(h_l=(-.02, -.18, .28), hf_l=(-.8, .4, .5), g_l=.8)), (.66, dict(h_l=(-.02, -.15, .29))), (.80, dict(h_l=(.05, -.16, .36), hf_l=(-.35, .35, .85), h_r=(-.12, -.15, .16))), (1, AR)], t)
@clip('hit', .45, False)
def _(t): return keys([(0, ST), (.22, dict(prot=(-10, 8, 0), spine=(-16, 18, 5), head=(12, -20, 8), pel=(0, -.04, -.05), h_l=(.30, -.24, .16), h_r=(-.28, -.22, .20), f_r=(-.12, 0, -.10), g_l=.5, g_r=.5)), (.5, dict(prot=(6, 2, 0), spine=(14, 4, 0), head=(-6, 0, 0))), (1, dict(BASE, **ST))], t)
LIE = dict(pel=(0, -HIP[1] + .115, -.10), prot=(-88, 0, 0), spine=(6, 0, 0), neck=(4, 0, 0), head=(10, 0, 0), h_l=(.42, -.24, -.06), h_r=(-.40, -.14, -.07), ep_l=(.3, -.2, -1), ep_r=(-.3, -.2, -1), f_l=(.19, .0, .60), f_r=(-.16, .0, .56), fp_l=-62, fp_r=-58, fy_l=32, fy_r=-30, kp_l=(.7, .0, 1), kp_r=(-.6, 0, 1), g_l=.35, g_r=.35, hn_l=(0, 0, 1), hn_r=(0, 0, 1))
@clip('knockdown', .95, False)
def _(t): return keys([(0, ST), (.16, dict(prot=(-14, 0, 0), spine=(-18, 0, 0), pel=(0, -.02, -.08), h_l=(.36, .0, .24), h_r=(-.36, .0, .24), f_l=(.10, .10, .12), fp_l=-10, head=(18, 0, 0), ep_l=(.4, -.2, -1), ep_r=(-.4, -.2, -1))), (.48, dict(prot=(-48, 0, 0), spine=(22, 0, 0), pel=(0, -HIP[1] + .20, -.17), f_l=(.13, .16, .42), f_r=(-.13, .05, .36), fp_l=-34, fp_r=-26, h_l=(.40, -.24, .02), h_r=(-.40, -.24, .02), head=(24, 0, 0))), (.64, dict(LIE, prot=(-82, 0, 0), head=(-2, 0, 0), f_l=(.17, .10, .58))), (.78, dict(LIE, pel=(0, -HIP[1] + .13, -.10))), (1, LIE)], t)
@clip('getup', 1.9, False)
def _(t): return keys([(0, LIE), (.24, dict(prot=(-34, 10, 0), spine=(34, 6, 0), pel=(0, -HIP[1] + .125, -.08), h_l=(.30, -.36, -.16), h_r=(-.10, -.26, .26), head=(-4, 0, 0), f_l=(.15, 0, .52), f_r=(-.13, 0, .30), fp_l=-30, fp_r=0, kp_r=(-.2, .6, 1), kp_l=(.4, .5, 1), hn_l=(0, 0, 0), hn_r=(0, 0, 0))), (.46, face(dict(prot=(32, 16, 0), spine=(34, 4, 0), pel=(.02, -.46, -.05), f_l=(.13, 0, .16), fp_l=0, f_r=(-.12, .0, -.10), fp_r=48, head=(-30, 0, 0), fy_l=8, fy_r=-6), h_l=(.24, -.24, .14), h_r=(-.12, -.21, .20), hf_l=(-.2, -.35, .9), hf_r=(.2, -.35, .9), hn_l=(0, -1, -.3), hn_r=(0, -1, -.3))), (.70, face(dict(prot=(30, 4, 0), spine=(40, 0, 0), pel=(0, -.20, -.10), f_r=(-.12, 0, -.03), fp_r=0, head=(-32, 0, 0)), h_l=(.18, -.25, .10), h_r=(-.18, -.25, .10), hf_l=(-.2, -.5, .85), hf_r=(.2, -.5, .85), hn_l=(0, -.9, -.45), hn_r=(0, -.9, -.45))), (.86, dict(prot=(6, 0, 0), spine=(8, 0, 0), pel=(0, -.03, 0), h_l=(.29, -.33, .12), h_r=(-.29, -.33, .12), hf_l=(0, 0, 0), hf_r=(0, 0, 0), hn_l=(0, 0, 0), hn_r=(0, 0, 0))), (1, dict(BASE, **ST))], t)
@clip('stunned', 2.4)
def _(t):   # 目を回してふらふら
    p = {**ST, 'pel': (.045 * S(t), -.05 - .012 * S(2 * t), .035 * Cc(t)), 'prot': (4 * Cc(t), 0, -4 * S(t)), 'spine': (16 + 7 * Cc(t), 0, 9 * S(t)), 'head': (8 + 13 * Cc(t + .1), 0, 16 * S(t + .1)), 'h_l': (.27, -.38, .10 + .06 * Cc(t)), 'h_r': (-.27, -.38, .10 - .06 * Cc(t)), 'f_l': (.14, 0, .04), 'f_r': (-.14, 0, -.04), 'g_l': .15, 'g_r': .15}; return p
@clip('cower', 1.2)
def _(t): q = .006 * S(t * 6); return dict(pel=(q, -.42, -.12), prot=(24, 0, 0), spine=(48, 0, 0), neck=(16, 0, 0), head=(18 + 2 * S(4 * t), 0, 0), f_l=(.13, 0, .08), f_r=(-.13, 0, -.06), fp_l=8, fp_r=26, kp_l=(.35, 0, 1), kp_r=(-.35, 0, 1), h_l=(.09 + q, .13, .12), h_r=(-.09 + q, .13, .12), hf_l=(-.7, .5, -.5), hf_r=(.7, .5, -.5), hn_l=(0, -.6, -.8), hn_r=(0, -.6, -.8), ep_l=(1, -.3, .7), ep_r=(-1, -.3, .7), sh_l=(16, 8), sh_r=(16, 8), g_l=.15, g_r=.15)
@clip('handsup', 2.0)
def _(t): q = .006 * S(3 * t); return add({**ST, 'h_l': (.30, .22 + q, .08), 'h_r': (-.30, .22 - q, .08), 'ep_l': (1, -.6, .1), 'ep_r': (-1, -.6, .1), 'hf_l': (.1, 1, 0), 'hf_r': (-.1, 1, 0), 'hn_l': (0, 0, 1), 'hn_r': (0, 0, 1), 'g_l': .05, 'g_r': .05, 'th_l': 0, 'th_r': 0, 'pel': (0, -.02, 0), 'sh_l': (16, 0), 'sh_r': (16, 0)}, head=(-3, 4 * S(t), 0), spine=(-2, 0, 0))
# ---------- 着座: 座面 0.47m。腿の付け根(関節)は座面+0.09
SEAT = .47; SY = SEAT + .092 - HIP[1]
SIT = dict(pel=(0, SY, -.02), prot=(-6, 0, 0), spine=(8, 0, 0), f_l=(.12, 0, .40), f_r=(-.12, 0, .37), fy_l=8, fy_r=-8, kp_l=(.12, .6, 1), kp_r=(-.12, .6, 1), h_l=(.13, -.335, .24), h_r=(-.13, -.335, .24), hf_l=(-.15, -.35, 1), hf_r=(.15, -.35, 1), hn_l=(0, -1, -.3), hn_r=(0, -1, -.3), ep_l=(.9, -.3, -.6), ep_r=(-.9, -.3, -.6), g_l=.15, g_r=.15)
@clip('sit', 4.0, abs=True)
def _(t): return add(SIT, spine=(1.0 * S(2 * t), 0, 0), head=(1.5 * S(t), 5 * S(t + .1), 0))
DR = dict(SIT, prot=(-10, 0, 0), spine=(9, 0, 0), f_l=(.14, .02, .50), f_r=(-.10, .03, .52), fp_l=-18, fp_r=-24, h_l=(.17, -.13, .36), h_r=(-.17, -.13, .36), hf_l=(-.45, .55, .5), hf_r=(.45, .55, .5), hn_l=(-.55, -.25, .75), hn_r=(.55, -.25, .75), ep_l=(.9, -1, -.1), ep_r=(-.9, -1, -.1), g_l=.85, g_r=.85, th_l=.7, th_r=.7, head=(-3, 0, 0))
@clip('drive', 2.0, abs=True)
def _(t): return add(DR, h_l=(0, .008 * S(t), 0), h_r=(0, -.008 * S(t), 0), spine=(.5 * S(2 * t), 0, .5 * S(t)), head=(.8 * S(2 * t), 0, -.5 * S(t)))
@clip('ride_scooter', 2.4, abs=True)
def _(t): return add(dict(SIT, spine=(10, 0, 0), f_l=(.10, .06, .34), f_r=(-.10, .06, .34), fy_l=2, fy_r=-2, h_l=(.23, -.21, .37), h_r=(-.23, -.21, .37), hf_l=(-.12, .02, 1), hf_r=(.12, .02, 1), hn_l=(-.1, -1, 0), hn_r=(.1, -1, 0), ep_l=(1, -.7, -.2), ep_r=(-1, -.7, -.2), g_l=.82, g_r=.82, th_l=.8, th_r=.8, head=(-4, 0, 0)), spine=(.6 * S(2 * t), 0, .4 * S(t)), head=(.6 * S(2 * t + .1), 1.2 * S(t), 0))
@clip('ride_bike', 1.0, abs=True, seat=.80, crank=[0, .29, .16, .16])
def _(t):   # サドル高0.80m, クランク軸(y.29, z.16) 半径.16
    p = dict(pel=(0, .80 + .085 - HIP[1], -.06), prot=(12, 0, 2.2 * S(t)), spine=(12, 0, -2.5 * S(t)), neck=(2, 0, 0), head=(-18, 0, 0), h_l=(.24, -.33, .40), h_r=(-.24, -.33, .40), hf_l=(-.15, -.15, 1), hf_r=(.15, -.15, 1), hn_l=(-.15, -1, 0), hn_r=(.15, -1, 0), ep_l=(1, -.6, -.3), ep_r=(-1, -.6, -.3), g_l=.82, g_r=.82, th_l=.8, th_r=.8, fy_l=0, fy_r=0, kp_l=(.05, .4, 1), kp_r=(-.05, .4, 1))
    for s, o in (('l', 0), ('r', .5)): a = 2 * np.pi * (t + o); p['f_' + s] = (SGN[s] * .10, .29 + .16 * np.cos(a) + .015, .16 + .16 * np.sin(a) - .10); p['fp_' + s] = 10 + 10 * np.sin(a + 2.6)
    return p
@clip('ride_horse', .9, abs=True)
def _(t):   # 競走馬: 前へ倒して手綱を握り、あぶみに足を掛ける。拍子に合わせて上体と拳を送る（腰は本体が鞍へ合わせる）
    a = S(t); p = dict(SIT, pel=(0, SY, -.02), prot=(14 + 1.5 * a, 0, 0), spine=(30 + 3 * a, 0, 0), neck=(-4, 0, 0), head=(-34 - 3 * a, 0, 0), hs_l=0., hs_r=0., g_l=.95, g_r=.95, th_l=.9, th_r=.9)
    for s, g in SGN.items(): p['h_' + s] = (g * .085, .68 + .012 * a, .40 + .035 * S(t + .1)); p['hf_' + s] = (-g * .25, -.15, 1); p['hn_' + s] = (-g * .8, -.6, 0); p['ep_' + s] = (g * .8, -.5, -.6); p['f_' + s] = (g * .325, -.265, .085); p['fy_' + s] = g * 14; p['fp_' + s] = -8; p['kp_' + s] = (g * .75, .3, 1)
    return p
@clip('enter_car', 1.1, False, abs=False)
def _(t): return keys([(0, ST), (.25, dict(h_r=(-.10, -.18, .36), hf_r=(.1, 0, 1), g_r=.7, spine=(12, 0, 0))), (.55, dict(h_r=(-.32, -.14, .12), f_r=(-.24, .14, .10), pel=(-.08, -.12, .0), prot=(10, 18, -8), spine=(26, 0, -8), head=(-6, 0, -8), h_l=(.16, -.1, .34))), (1, dict(DR, hs_l=1., hs_r=1.))], t)
@clip('exit_car', 1.0, False, abs=False)
def _(t): return keys([(0, DR), (.35, dict(prot=(6, -24, 0), spine=(24, 0, 0), f_l=(.28, .10, .26), fp_l=0, h_l=(.30, -.18, .20), g_l=.3, head=(-6, 10, 0))), (.62, dict(pel=(.10, -.18, .02), h_l=(.29, -.30, .16), hf_l=(0, -.3, .6), hn_l=(-.7, -.2, 0), prot=(18, -16, 0), spine=(22, 0, 0), f_l=(.20, 0, .10), f_r=(-.02, .12, .16), fp_r=0, h_r=(-.2, -.3, .2), hf_r=(0, 0, 0), hn_r=(0, 0, 0), g_r=.3)), (1, dict(BASE, **ST))], t)
@clip('pickup', 1.0, False)
def _(t):   # 片膝を深く折り、右手を足元の地面へ。左手は膝に置いて「よっこらせ」と立つ
    return keys([(0, ST), (.17, dict(pel=(-.01, -.12, -.06), prot=(12, 0, 0), spine=(18, -4, -2), h_r=(-.17, -.17, .40), h_l=(.21, -.20, .37), f_l=(.12, 0, .06), f_r=(-.12, 0, -.08))), (.40, face(dict(pel=(-.02, -.485, -.10), prot=(35, 4, 0), spine=(44, -14, -6), neck=(2, 0, 0), head=(-16, 6, 0), h_r=(.0, -.44, .34), hf_r=(.1, -.8, .6), g_r=.1, f_l=(.12, 0, .12), f_r=(-.12, 0, -.13), fp_r=38, kp_l=(.35, 0, 1), kp_r=(-.75, 0, 1)), h_l=(.25, -.21, .13), hf_l=(-.2, -.4, .9), hn_l=(0, -1, -.3))), (.52, dict(g_r=.9, pel=(-.02, -.49, -.10))), (.76, face(dict(pel=(0, -.15, -.08), prot=(20, 0, 0), spine=(28, -4, 0), h_r=(-.16, -.26, .34), fp_r=0), h_l=(.20, -.30, .12))), (1, dict(BASE, **ST, g_r=.9))], t)
CA = dict(h_l=(.135, -.24, .30), h_r=(-.135, -.24, .30), hf_l=(-.35, .1, 1), hf_r=(.35, .1, 1), hn_l=(-.5, .85, 0), hn_r=(.5, .85, 0), ep_l=(.7, -1, -.4), ep_r=(-.7, -1, -.4), g_l=.35, g_r=.35, spine=(-5, 0, 0), head=(2, 0, 0))
@clip('carry_idle', 3.0)
def _(t): return add({**ST, **CA}, pel=(.010 * S(t), -.015, 0), spine=(.8 * S(2 * t), 0, 0), h_l=(0, .004 * S(2 * t), 0), h_r=(0, .004 * S(2 * t), 0), head=(0, 4 * S(t), 0))
@gclip('carry_walk')
def _(t): p = gait(t, GAITS['carry_walk'], bob=.012, crouch=.025, lean=0, spine_yaw=5); p.update({k: v for k, v in CA.items() if k not in ('spine', 'head')}); return add(p, spine=(-5, 0, 0), h_l=(0, .010 * S(2 * t), 0), h_r=(0, .010 * S(2 * t), 0))
@clip('bow', 2.0, False)
def _(t): d = dict(h_l=(.12, -.40, .19), h_r=(-.12, -.40, .19), hf_l=(-.3, -1, .1), hf_r=(.3, -1, .1), f_l=(.06, 0, 0), f_r=(-.06, 0, 0), g_l=.1, g_r=.1); return keys([(0, d), (.36, dict(prot=(26, 0, 0), pel=(0, -.012, -.09), spine=(26, 0, 0), neck=(8, 0, 0), head=(8, 0, 0), h_l=(.12, -.37, .19), h_r=(-.12, -.37, .19))), (.62, dict(spine=(27, 0, 0))), (1, dict(BASE, **d))], t)
@clip('wave', 1.6)
def _(t): a = S(2 * t); return add({**ST, 'h_r': (-.32 - .07 * a, .22, .12), 'ep_r': (-1, -.8, 0), 'hf_r': (-.35 * a, 1, .1), 'hn_r': (0, 0, 1), 'g_r': .05, 'th_r': 0, 'sh_r': (14, 0)}, spine=(0, 0, 2.5 * S(t)), head=(-2, 0, 4 * S(t)), pel=(.01 * S(t), -.008, 0))
@clip('cheer', 1.0)
def _(t): a = .5 - .5 * np.cos(4 * np.pi * t); p = {**ST, 'h_l': (.24, .18 + .17 * a, .10), 'h_r': (-.24, .18 + .17 * a, .10), 'ep_l': (1, -.5, .2), 'ep_r': (-1, -.5, .2), 'g_l': 1, 'g_r': 1, 'th_l': 1, 'th_r': 1, 'hf_l': (0, 1, .1), 'hf_r': (0, 1, .1), 'hn_l': (0, 0, 1), 'hn_r': (0, 0, 1), 'sh_l': (10 + 10 * a, 0), 'sh_r': (10 + 10 * a, 0), 'pel': (0, -.075 + .085 * a, 0), 'fp_l': 28 * a, 'fp_r': 28 * a}; return add(p, spine=(-6 * a + 4, 0, 0), head=(-10 * a, 0, 0))
@clip('dance', 6.4)
def _(t):   # 盆踊り: 手をかざす→払う→手拍子
    b = dict(ST, pel=(0, -.03, 0)); R_ = lambda **k: k
    p = keys([(0, dict(b, h_l=(.12, .20, .28), h_r=(-.26, -.12, .24), hf_l=(-.2, .6, .7), hn_l=(0, -.6, .8), hf_r=(.2, .2, 1), hn_r=(0, -1, .2), g_l=.05, g_r=.05, f_r=(-.10, 0, -.02), spine=(2, 14, 4), head=(-10, 14, 4))),
        (.125, R_(f_r=(-.11, .06, .10))), (.25, R_(h_l=(.26, -.12, .24), h_r=(-.12, .20, .28), hf_l=(-.2, .2, 1), hn_l=(0, -1, .2), hf_r=(.2, .6, .7), hn_r=(0, -.6, .8), f_r=(-.10, 0, .02), f_l=(.10, 0, .02), spine=(2, -14, -4), head=(-10, -14, -4), pel=(-.03, -.03, 0))), (.375, R_(f_l=(.11, .06, .10), h_l=(.16, .10, .32), h_r=(-.16, .10, .32))),
        (.5, R_(h_l=(.34, -.20, .10), h_r=(-.34, -.20, .10), hf_l=(.5, -.2, .8), hf_r=(-.5, -.2, .8), hn_l=(0, -1, 0), hn_r=(0, -1, 0), f_l=(.10, 0, .02), spine=(10, 0, 0), head=(-2, 0, 0), pel=(0, -.07, -.02))), (.66, R_(h_l=(.10, -.08, .32), h_r=(-.10, -.08, .32), hf_l=(-.1, .5, 1), hf_r=(.1, .5, 1), hn_l=(-1, 0, 0), hn_r=(1, 0, 0), spine=(3, 0, 0), pel=(0, -.02, 0))), (.70, R_(h_l=(.028, -.08, .33), h_r=(-.028, -.08, .33))), (.76, R_(h_l=(.10, -.08, .32), h_r=(-.10, -.08, .32))), (.80, R_(h_l=(.028, -.08, .33), h_r=(-.028, -.08, .33))), (.86, R_(h_l=(.12, -.05, .32), h_r=(-.14, -.10, .30))),
        (1, dict(h_l=(.12, .20, .28), h_r=(-.26, -.12, .24), hf_l=(-.2, .6, .7), hn_l=(0, -.6, .8), hf_r=(.2, .2, 1), hn_r=(0, -1, .2), f_r=(-.10, 0, -.02), spine=(2, 14, 4), head=(-10, 14, 4), pel=(0, -.03, 0)))], t); return p
@clip('taiso', 6.0)
def _(t):   # 独自の体操: 腕を大きく回す→横曲げ→屈伸
    up = lambda x, y, z=.05: dict(h_l=(x, y, z), h_r=(-x, y, z), ep_l=(1, -.2, -.3), ep_r=(-1, -.2, -.3), hf_l=(0, 0, 0), hf_r=(0, 0, 0)); b = dict(f_l=(.15, 0, 0), f_r=(-.15, 0, 0), fy_l=8, fy_r=-8, g_l=.1, g_r=.1); s0 = up(.24, -.42)
    return keys([(0, dict(b, **s0)), (.09, up(.17, -.10, .44)), (.18, dict(up(.13, .43, .02), spine=(-6, 0, 0), head=(-14, 0, 0), pel=(0, .02, 0), fp_l=18, fp_r=18)), (.28, dict(up(.46, .02, -.02), spine=(0, 0, 0), head=(-4, 0, 0), pel=(0, -.03, 0), fp_l=0, fp_r=0)), (.36, up(.24, -.42)), (.415, dict(h_l=(.47, .02, .02), h_r=(-.23, -.40, .02))), (.47, dict(h_l=(.13, .43, .0), h_r=(-.22, -.38, .02), spine=(0, 0, 24), prot=(0, 0, 4), pel=(.05, -.02, 0), head=(0, 0, 8))), (.515, dict(h_l=(.47, .02, .02))), (.56, dict(up(.24, -.40), spine=(0, 0, 0), prot=(0, 0, 0), pel=(0, -.01, 0), head=(-4, 0, 0))), (.615, dict(h_r=(-.47, .02, .02))), (.67, dict(h_r=(-.13, .43, .0), h_l=(.22, -.38, .02), spine=(0, 0, -24), prot=(0, 0, -4), pel=(-.05, -.02, 0), head=(0, 0, -8))), (.715, dict(h_r=(-.47, .02, .02))), (.76, dict(up(.24, -.40), spine=(0, 0, 0), prot=(0, 0, 0), pel=(0, -.01, 0), head=(-4, 0, 0))), (.88, dict(h_l=(.16, -.36, .24), h_r=(-.16, -.36, .24), pel=(0, -.28, -.08), prot=(16, 0, 0), spine=(24, 0, 0), head=(-22, 0, 0), kp_l=(.4, 0, 1), kp_r=(-.4, 0, 1))), (1, dict(BASE, **b, **s0))], t)
FA = dict(f_l=(.16, 0, .16), f_r=(-.15, 0, -.12), fy_l=6, fy_r=-34, g_l=1, g_r=1, th_l=1, th_r=1, pel=(0, -.08, -.03), hn_l=(-.3, -.8, .3), hn_r=(.3, .8, -.4), ep_r=(-1, -.5, -.3), ep_l=(1, -.6, -.3))
@clip('farm', 1.9)
def _(t): return keys([(0, dict(FA, prot=(18, -8, 0), spine=(30, 0, 0), h_r=(-.12, -.34, .22), h_l=(.03, -.26, .36), hf_r=(.7, -.1, .6), hf_l=(-.7, -.3, .7), head=(-14, 0, 0))), (.38, dict(prot=(-2, -10, 0), spine=(-6, -6, 0), pel=(0, -.04, -.05), h_r=(-.16, .10, .14), h_l=(-.02, .20, .22), hf_r=(.6, .5, .1), hf_l=(-.6, .5, .1), head=(4, 10, 0))), (.55, dict(prot=(28, -4, 0), spine=(42, 2, 0), pel=(0, -.17, -.05), h_r=(-.10, -.30, .30), h_l=(.05, -.20, .42), hf_r=(.6, -.4, .6), hf_l=(-.6, -.6, .6), head=(-22, 0, 0))), (.78, dict(pel=(0, -.14, -.09), h_r=(-.12, -.36, .20), h_l=(.03, -.28, .33))), (1, dict(prot=(18, -8, 0), spine=(30, 0, 0), pel=(0, -.08, -.03), h_r=(-.12, -.34, .22), h_l=(.03, -.26, .36), hf_r=(.7, -.1, .6), hf_l=(-.7, -.3, .7), head=(-14, 0, 0)))], t)
@clip('pull', 2.2, False)
def _(t):
    lo = dict(f_l=(.19, 0, .06), f_r=(-.19, 0, .04), fy_l=18, fy_r=-18, kp_l=(.45, 0, 1), kp_r=(-.45, 0, 1), pel=(0, -.36, -.16), prot=(36, 0, 0), spine=(38, 0, 0), h_l=(.045, -.41, .22), h_r=(-.045, -.41, .22), hf_l=(-.2, -1, .3), hf_r=(.2, -1, .3), g_l=.9, g_r=.9, th_l=.9, th_r=.9, head=(-8, 0, 0)); q = .012 * S(t * 14) * (t < .55) * (t > .2)
    p = keys([(0, dict(ST, **{k: BASE[k] for k in ('pel', 'h_l', 'h_r', 'hf_l', 'hf_r')})), (.09, dict(lo, pel=(0, -.13, -.08), prot=(14, 0, 0), spine=(18, 0, 0), h_l=(.13, -.17, .41), h_r=(-.13, -.17, .41), g_l=.2, g_r=.2)), (.18, {**lo, 'h_l': (.045, -.37, .34), 'h_r': (-.045, -.37, .34)}), (.36, dict(pel=(0, -.34, -.20), spine=(32, 0, 0))), (.54, dict(pel=(0, -.32, -.23), spine=(26, 0, 0), head=(-20, 0, 0))), (.66, dict(pel=(0, -.09, -.12), prot=(-14, 0, 0), spine=(-12, 0, 0), h_l=(.05, .02, .38), h_r=(-.05, .02, .38), hf_l=(-.2, .2, 1), hf_r=(.2, .2, 1), head=(-6, 0, 0), f_l=(.19, 0, .06))), (.80, dict(prot=(-4, 0, 0), spine=(-4, 0, 0), pel=(0, -.03, -.02), h_l=(.08, .17, .42), h_r=(-.08, .17, .42), hf_l=(-.2, 1, .2), hf_r=(.2, 1, .2), head=(-14, 0, 0))), (1, dict(BASE, **{**ST, 'g_r': .9}))], t); return add(p, pel=(q, 0, 0))
@clip('phone', 3.6)
def _(t): return add({**ST, 'h_r': (-.155, .055, .09), 'ep_r': (-.8, -1, .25), 'hf_r': (.12, 1, -.15), 'hn_r': (.9, 0, -.3), 'g_r': .55, 'h_l': (.10, -.27, .16), 'hf_l': (-1, .2, .3), 'hn_l': (0, 0, -1), 'ep_l': (1, -.4, -.3)}, head=(4 + 2 * S(2 * t), -6 + 3 * S(t), -5), pel=(.012 * S(t), -.01, 0), spine=(2, 2 * S(t), 0))
@clip('eat', 2.0, abs=True)
def _(t): p = keys([(0, dict(SIT, h_l=(.10, -.20, .25), hf_l=(-.4, .1, .9), hn_l=(-.2, 1, 0), g_l=.35, h_r=(-.12, -.20, .27), hf_r=(.3, .1, 1), hn_r=(.8, -.5, 0), g_r=.65, spine=(12, 0, 0), head=(8, 0, 0))), (.35, dict(h_r=(-.055, .035, .17), hf_r=(.45, .2, -.2), head=(0, 0, 0), spine=(16, 0, 0))), (.5, dict(h_r=(-.055, .035, .17))), (1, dict(h_r=(-.12, -.20, .27), hf_r=(.3, .1, 1), spine=(12, 0, 0), head=(8, 0, 0)))], t); return add(p, head=(1.5 * S(6 * t), 0, 0))
@clip('sleep', 4.0)
def _(t): return add(dict(LIE, h_l=(.07, -.25, .13), h_r=(-.06, -.29, .13), hf_l=(-1, -.2, .1), hf_r=(1, -.1, .1), hn_l=(0, 0, -1), hn_r=(0, 0, -1), ep_l=(1, -.3, -.3), ep_r=(-1, -.3, -.3), f_l=(.08, 0, .66), f_r=(-.08, 0, .66), kp_l=(.1, 1, .3), kp_r=(-.1, 1, .3), fy_l=16, fy_r=-16), spine=(1.4 * S(t), 0, 0), h_l=(0, 0, .008 * S(t)), h_r=(0, 0, .008 * S(t)))
@clip('swim', 1.5, speed=lambda: 1.0)
def _(t):   # 犬かき。水面=床+1.2m 付近に頭
    p = dict(prot=(56, 0, 5 * S(t)), pel=(0, .16 + .015 * S(2 * t), -.25), spine=(-6, 8 * S(t), 0), neck=(-24, 0, 0), head=(-30, 0, 0), g_l=.1, g_r=.1, hn_l=(0, -.3, -1), hn_r=(0, -.3, -1))
    for s, o in (('l', 0), ('r', .5)): a = 2 * np.pi * (t + o); g = SGN[s]; p['h_' + s] = (g * .15, .12 + .17 * np.cos(a), .27 + .13 * np.sin(a)); p['ep_' + s] = (g, -.4, .4); hp = HIP + A(p['pel']); k = np.sin(2 * a); p['f_' + s] = (g * .10, hp[1] - .42 + .13 * k - ANK, hp[2] - .52 + .05 * np.cos(2 * a)); p['fp_' + s] = 95 - 0 * k; p['kp_' + s] = (g * .1, 0, 1)
    return p

@clip('mantle', .8, False)
def _(t):   # 両手で縁をつかみ、膝をかけて登り切る（上への移動は本体側）
    return keys([(0, dict(ST, h_l=(.17, .34, .26), h_r=(-.17, .34, .26), hf_l=(0, .5, 1), hf_r=(0, .5, 1), hn_l=(0, -1, .3), hn_r=(0, -1, .3), g_l=.35, g_r=.35, ep_l=(1, -.7, 0), ep_r=(-1, -.7, 0), pel=(0, -.02, -.04), head=(-20, 0, 0), fp_l=25, fp_r=25)), (.38, dict(h_l=(.19, -.20, .30), h_r=(-.19, -.20, .30), spine=(32, 0, 0), prot=(14, 0, 0), pel=(0, -.10, -.10), f_r=(-.13, .30, .16), fp_r=5, f_l=(.10, .06, -.12), fp_l=40, head=(-18, 0, 0))), (.64, face(dict(prot=(14, 0, 0), spine=(38, 0, 0), pel=(0, -.26, -.08), f_r=(-.12, 0, .10), fp_r=0, f_l=(.11, .02, -.12), fp_l=30), h_l=(.20, -.24, .13), h_r=(-.18, -.22, .20), hf_l=(-.2, -.4, .85), hf_r=(.2, -.4, .85), hn_l=(-.2, -1, -.3), hn_r=(.2, -1, -.3))), (1, dict(BASE, **ST))], t)
@clip('fish', 3.2)
def _(t): return add({**ST, 'h_r': (-.10, -.27, .27), 'h_l': (.02, -.23, .36), 'hf_r': (.35, .1, 1), 'hf_l': (-.7, .1, .8), 'hn_r': (.9, -.3, 0), 'hn_l': (-.4, .9, 0), 'g_r': .85, 'g_l': .8, 'th_r': .8, 'th_l': .8, 'ep_r': (-.9, -.7, -.3), 'ep_l': (.9, -.8, 0), 'pel': (0, -.03, -.01)}, h_l=(0, .010 * S(2 * t), 0), h_r=(0, .005 * S(2 * t), 0), spine=(3 + S(t), 0, 0), head=(6 + 1.5 * S(t + .2), 4 * S(t), 0))
@clip('arrested', 3.0)
def _(t): return add({**ST, 'h_l': (.045, -.40, -.17), 'h_r': (-.045, -.40, -.17), 'ep_l': (1, .1, -.7), 'ep_r': (-1, .1, -.7), 'hf_l': (-.3, -1, 0), 'hf_r': (.3, -1, 0), 'hn_l': (0, 0, -1), 'hn_r': (0, 0, -1), 'g_l': .5, 'g_r': .5, 'spine': (10, 0, 0), 'head': (14, 0, 0), 'pel': (0, -.015, 0)}, spine=(S(t), 0, 0), head=(0, 7 * S(t), 0), pel=(.012 * S(t), 0, 0))

GND = None
def ground(X, L):   # 体の最下点を床に合わせる量
    global GND
    if GND is None: GND = rawmesh('oyaji')
    v, _, _ = pose(GND, L, X, 'roll', False); return -v[:, 1].min()

def sink(c, n):
    """脚が届かない瞬間に合わせて腰を落とす量（周期的になめらか）"""
    d = np.zeros(n - 1); L = (np.linalg.norm(REST['legl'][0]) + np.linalg.norm(REST['legl'][1])) * (.955 if c['dur'] < .45 else .972 if c['dur'] < .7 else .985)
    for i in range(n - 1):
        _, X, _ = solve(c['fn'](i / (n - 1)))
        for s in 'lr': q = X['thigh_' + s] - X['_t' + s]; d[i] = max(d[i], q[1] - np.sqrt(max(1e-6, L * L - q[0] ** 2 - q[2] ** 2)))
    raw = d.max(); w = max(1, (n - 1) // 10); d = np.max([np.roll(d, k) for k in range(-w, w + 1)], 0); box = lambda q: sum(np.roll(q, k) for k in range(-w, w + 1)) / (2 * w + 1); return box(box(d)), raw

FAST = ('punch1', 'punch2', 'kick', 'swing', 'swing2h', 'throw', 'jump', 'land', 'hit')   # 速い動きは毎秒60コマで書き出す
NOSTEP = ('swim', 'knockdown', 'getup', 'roll', 'sleep', 'drive', 'ride_scooter', 'ride_bike', 'ride_horse', 'jump', 'fall', 'mantle')
def steps(P, n):
    """足を置き直す所は持ち上げて運び、ごく小さなずれは止める（すり足で滑らせない）"""
    for s in 'lr':
        F = A([q.get('f_' + s, BASE['f_' + s]) for q in P], float); d = np.linalg.norm(np.diff(F[:, [0, 2]], axis=0), axis=1); i = 0
        while i < n - 1:
            if d[i] < 2e-4: i += 1; continue
            j = i
            while j < n - 1 and d[j] >= 2e-4: j += 1
            tr = d[i:j].sum(); u = np.concatenate([[0], np.cumsum(d[i:j])]) / tr; on = F[i:j + 1, 1].max() < .03
            if on and tr < .012 and j == n - 1 and i == 0: F[i:j + 1, [0, 2]] = F[i, [0, 2]]
            elif on:   # 動く時間の中で、離す→運ぶ→着く
                k = np.linspace(0, 1, j - i + 1); q = np.clip((k - .12) / .76, 0, 1); w = q * q * (3 - 2 * q); a, b = F[i].copy(), F[j].copy(); F[i:j + 1, 0] = a[0] + (b[0] - a[0]) * w; F[i:j + 1, 2] = a[2] + (b[2] - a[2]) * w; F[i:j + 1, 1] = np.maximum(F[i:j + 1, 1], min(.06, .022 + .30 * tr) * np.sin(np.pi * np.clip((k - .02) / .96, 0, 1)) ** 2)
            elif tr > .03: F[i:j + 1, 1] = np.maximum(F[i:j + 1, 1], .032 * np.sin(np.pi * np.linspace(0, 1, j - i + 1)) ** .8)
            i = j
        for q, f in zip(P, F): q['f_' + s] = tuple(f)
FIX = {}
def fixes():
    """motion_fix.py が求めた、手を服の外へ出す補正（世界の向き[m]、周期の中の折れ線）"""
    if not FIX:
        f = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'clip_fix.json'); FIX.update({'_': 0}); FIX.update(json.load(open(f)) if os.path.exists(f) else {})
    return FIX
def smooth(V, x, loop):
    """補正の折れ線をなめらかな曲線で通す（角で手がカクつかない）。V: 等間隔、loop なら両端は同じ点"""
    m = len(V) - 1; q = min(x, 1 - 1e-9) * m; i = int(q); u = q - i; at = (lambda k: V[k % m]) if loop else (lambda k: V[min(max(k, 0), m)]); a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2); return b * (2 * u ** 3 - 3 * u * u + 1) + c * (3 * u * u - 2 * u ** 3) + (c - a) / 2 * (u ** 3 - 2 * u * u + u) + (d - b) / 2 * (u ** 3 - u * u)
def sample(name, phase=None):
    if CL[name].get('fr') is not None: return np.linspace(0, CL[name]['dur'], len(CL[name]['fr'])), CL[name]['fr']   # motion_in から
    c = CL[name]; n = max(2, int(round(c['dur'] * (60 if (c.get('gait') and c['dur'] < .7) or name in FAST else FPS))) + 1); out = []; sk, _ = sink(c, n) if c.get('gait') else (None, 0)
    P_ = [dict(c['fn'](i / (n - 1) % 1. if c['loop'] else i / (n - 1))) for i in range(n)]; tw = None; fx = fixes().get(name)
    if not c.get('gait') and name not in NOSTEP and not c.get('abs'): steps(P_, n)
    for i in range(n):
        p = P_[i]; a = p.pop('_fr', None)
        if fx:
            for s in 'lr':
                if s in fx: p['o_' + s] = tuple(smooth(A(fx[s], float), i / (n - 1), c['loop']))
        if sk is not None: p['pel'] = tuple(A(p['pel'], float) - [0, sk[i % (n - 1)], 0])
        R, X, L = solve(p, tw); tw = {s: X['_tw' + s] for s in 'lr'}
        if a is not None:   # 前転: 足の向きも体と回す
            for s in 'lr': R['foot_' + s] = E((a, 0, 0)); L['foot_' + s] = R['calf_' + s].T @ R['foot_' + s]; L['ball_' + s] = np.eye(3)
        if name == 'swim': 
            for s in 'lr': R['foot_' + s] = R['calf_' + s] @ Rx(np.radians(45)); L['foot_' + s] = Rx(np.radians(45)); L['ball_' + s] = np.eye(3)
        if name in ('roll', 'knockdown', 'getup', 'sleep'):   # 床へ接地（回転中は浮きも消す）
            g = ground(X, L); r = 1.
            if name != 'roll': g = max(g, 0)
            X['pelvis'] = X['pelvis'] + np.array([0, g * r, 0])
        out.append((R, X, L))
    return np.linspace(0, c['dur'], n), out

FING = [b for b in BONES if b.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb')]
def export(path):
    g = core.Glb(); nd = g.skeleton(J); an = []; meta = {}
    for name, c in CL.items():
        T, fr = sample(name); sm, ch = [], []; tin = {}
        def tacc(ix):
            k = tuple(ix)
            if k not in tin: tin[k] = g.acc(T[list(ix)].astype(np.float32), 'SCALAR', 5126, mm=True)
            return tin[k]
        for b in BONES:
            Q = A([quat(L[b]) for _, _, L in fr])
            for i in range(1, len(Q)):
                if Q[i] @ Q[i - 1] < 0: Q[i] = -Q[i]
            if b in ('Root',): continue
            if np.abs(Q - Q[0]).max() < 1e-3:
                if np.abs(Q[0][:3]).max() < 1e-4 and b not in ('spine_01',): pass
                ix = [0]
            else:   # 誤差しきい値つき間引き
                ix = [0]; i = 0; tol = .010 if b in FING else .0035 if b.startswith(('hand', 'ball', 'clav')) else .0022
                while i < len(Q) - 1:
                    j = i + 1
                    while j + 1 < len(Q):
                        k = np.arange(i, j + 2); w = (T[k] - T[i]) / (T[j + 1] - T[i]); I = Q[i] * (1 - w)[:, None] + Q[j + 1] * w[:, None]; I /= np.linalg.norm(I, axis=1, keepdims=True)
                        if np.abs(I - Q[k]).max() > tol: break
                        j += 1
                    ix.append(j); i = j
            sm.append(dict(input=tacc(ix), output=g.acc(Q[ix], 'VEC4', 5126), interpolation='LINEAR')); ch.append(dict(sampler=len(sm) - 1, target=dict(node=nd[BI[b]], path='rotation')))
        X = A([x['pelvis'] for _, x, _ in fr]); ix = list(range(len(X))) if np.ptp(X, axis=0).max() > 1e-4 else [0]; sm.append(dict(input=tacc(ix), output=g.acc(X[ix], 'VEC3', 5126), interpolation='LINEAR')); ch.append(dict(sampler=len(sm) - 1, target=dict(node=nd[BI['pelvis']], path='translation')))
        an.append(dict(name=name, samplers=sm, channels=ch)); m = dict(dur=c['dur'], loop=c['loop'])
        for k in ('abs', 'seat', 'crank', 'gait'):
            if c.get(k): m[k] = c[k]
        if c.get('speed'): m['speed'] = round(float(c['speed']()), 4)
        meta[name] = m
    g.j['animations'] = an; g.j['scenes'][0]['extras'] = dict(clips=meta, leg=float(J['thigh_l'][1] - J['foot_l'][1]), pelvis=J['pelvis'].tolist(), hip=HIP.tolist(), seat=SEAT); g.save(path); json.dump(g.j['scenes'][0]['extras'], open(path + '.json', 'w')); print(len(an), 'clips', os.path.getsize(path))

@lru_cache(None)
def rawmesh(name):
    import struct; b = open(geo.TMP + f'/raw/{name}.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; ct = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}; nc = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; return np.frombuffer(B, ct[a['componentType']], a['count'] * nc[a['type']], v['byteOffset']).reshape(a['count'], -1)
    p = j['meshes'][0]['primitives'][0]; t = p['attributes']; z = np.load(geo.TMP + f'/raw/{name}.npz'); JJ = {k: A(v) for k, v in json.load(open(geo.TMP + f'/raw/{name}.json'))['J'].items()}; W = np.zeros((len(acc(t['POSITION'])), len(BONES))); jn, wt = acc(t['JOINTS_0']), acc(t['WEIGHTS_0']); [np.add.at(W, (np.arange(len(W)), jn[:, k]), wt[:, k]) for k in range(4)]; return dict(v=acc(t['POSITION']).astype(float), n=acc(t['NORMAL']).astype(float), uv=acc(t['TEXCOORD_0']), t=acc(p['indices']).reshape(-1, 3).astype(int), W=W, tex=z['c0'], nrm=z['nrm'], orm=z['orm'], J=JJ, stoop=json.load(open(geo.TMP + f'/raw/{name}.json'))['stoop'])
def pose(m, L, X, name, stoop=True):
    """実行時と同じ再ターゲット: 骨盤位置は脚長比、着座は絶対"""
    Jc = m['J']; r = (Jc['thigh_l'][1] - Jc['foot_l'][1]) / (J['thigh_l'][1] - J['foot_l'][1]); d = X['pelvis'] - J['pelvis']; P = Jc['pelvis'] + d * r
    if CL[name].get('abs'): P = Jc['pelvis'] + d * r; P[1] = X['pelvis'][1] + (Jc['pelvis'][1] - Jc['thigh_l'][1]) - (J['pelvis'][1] - J['thigh_l'][1])
    R, Y = {}, {}
    st = m['stoop'] if stoop and name in ('idle', 'talk', 'walk', 'idle2', 'talk2') else 0
    for i, b in enumerate(BONES):
        q = L[b]
        if st and b.startswith('spine'): q = Rx(st / 3) @ q
        if st and b in ('neck_01', 'head'): q = Rx(-st * .42) @ q
        p = PAR[i]
        if p < 0: R[b], Y[b] = q, np.zeros(3)
        else: pb = BONES[p]; R[b] = R[pb] @ q; Y[b] = P if b == 'pelvis' else Y[pb] + R[pb] @ (Jc[b] - Jc[pb])
    v = np.zeros_like(m['v']); n = np.zeros_like(v)
    for i, b in enumerate(BONES): w = m['W'][:, i:i + 1]; v += w * ((m['v'] - Jc[b]) @ R[b].T + Y[b]); n += w * (m['n'] @ R[b].T)
    return v, n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9), Y

def contact(names, path, who='ume', k=6, view=(3.6, 1.1, 2.0), wh=(230, 260)):
    from prev import render, sheet; ims = []
    for nm in names:
        T, fr = sample(nm); m = rawmesh(who)
        for i in np.linspace(0, len(fr) - (2 if CL[nm]['loop'] else 1), k).astype(int): v, n, _ = pose(m, fr[i][2], fr[i][1], nm); ims.append(render([dict(v=v, n=n, t=m['t'], uv=m['uv'], tex=m['tex'], nrm=m['nrm'], orm=m['orm'])], view, (0, .72, 0), 27, *wh, ss=1, sm=1024))
    sheet(ims, k, path)

def check(who='oyaji'):
    """接地滑り・めり込み・関節の向き"""
    bad = []; m = rawmesh(who)
    for nm in CL:
        T, fr = sample(nm); c = CL[nm]; mn = 9; sl = []
        for i in range(0, len(fr), max(1, len(fr) // 8)): v, _, Y = pose(m, fr[i][2], fr[i][1], nm); mn = min(mn, v[:, 1].min())
        for R, X, L in fr:
            for s in 'lr':
                for a, b, c_, nm_ in (('thigh_', 'calf_', 'foot_', 'knee'), ('upperarm_', 'lowerarm_', 'hand_', 'elbow')):
                    d1, d2 = X[b + s] - X[a + s], X[c_ + s] - X[b + s]; h = np.cross(n1(d1), n1(d2)); ax = (R[a + s] @ REST[('leg' if nm_ == 'knee' else 'arm') + s][2])
                    if h @ ax * (1) > .02 : pass
                    if nm_ == 'knee' and (R['calf_' + s].T @ (R['thigh_' + s])) is not None:
                        r = R['thigh_' + s].T @ R['calf_' + s]
        if c.get('speed') and c['loop'] and nm not in ('swim',):   # 接地中の足の速度
            sp = c['speed'](); dt = c['dur'] / (len(fr) - 1)
            for i in range(len(fr) - 1):
                for s in 'lr':
                    a, b = fr[i][1]['ball_' + s], fr[i + 1][1]['ball_' + s]
                    if a[1] < J['ball_l'][1] + .006 and b[1] < J['ball_l'][1] + .006: sl.append(abs((b[2] - a[2]) / dt + sp))
        print(f"{nm:12s} dur {c['dur']:.2f} minY {mn:+.3f}", f"slip max {max(sl):.2f} mean {np.mean(sl):.2f} / {c['speed']():.2f} m/s" if sl else '')

if __name__ == '__main__':
    a = sys.argv
    if '--check' in a: check()
    elif '--sheet' in a:
        L = a[a.index('--sheet') + 1]; L = list(CL) if L == 'all' else L.split(','); who = a[a.index('--who') + 1] if '--who' in a else 'ume'
        for i in range(0, len(L), 7): contact(L[i:i + 7], geo.TMP + f'/prev/clips{i // 7}.png', who); print(L[i:i + 7])
    else:   # motion_in/ に外の動きがあれば置き換えてから書き出す
        import motion_in; got = motion_in.install(); print('外の動き:', ', '.join(got) or 'なし（全部手作り）'); motion_in.AN.export(geo.TMP + '/raw/anims.glb')
