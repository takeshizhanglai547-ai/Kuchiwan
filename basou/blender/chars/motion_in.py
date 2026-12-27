"""外で作った動き(FBX/GLB)を読み、うちの53本の骨の動きへ写す。使い方は motion_in/README.md
  anims.py の書き出しが motion_in/<clip>.fbx|.glb を見つけると install() を呼び、手作りの動きと置き換える。
  python motion_in.py motion_in/walk_old.fbx            … 1本だけ試す（検査値を出す。anims.glb は書かない）
  python motion_in.py --selftest [clip,..]               … 口の確かめ: anims の動きを FBX に書き出し、読み戻して関節の位置を比べる"""
import os, sys, json, glob, numpy as np
import anims as AN
from human import BONES, BI, PAR
J = AN.J; A = np.array; n1 = AN.n1; FPS = 30
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'motion_in')
FING = [b for b in BONES if b.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb')]
NEED = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] + [b + s for s in 'lr' for b in ('clavicle_', 'upperarm_', 'lowerarm_', 'hand_', 'thigh_', 'calf_', 'foot_')]
STRIKE = dict(punch1='hand', punch2='hand', kick='foot', swing='hand', swing2h='hand', throw='hand', land='pelvis')   # 長さと当たる時刻をゲーム側が決めている動き
class Bad(SystemExit): pass
def stop(path, *m): raise Bad('\n'.join([f'[motion_in] {os.path.basename(path)} は使えません:'] + ['  ・' + x for x in m]))

# ---------- 小道具（回転は (コマ,3,3)）
def svd_rot(M): U, _, V = np.linalg.svd(M); D = np.linalg.det(U @ V); U = U.copy(); U[..., -1] *= np.sign(D)[..., None]; return U @ V
def between(a, b):
    """a を b へ向ける最小の回転"""
    a, b = n1(a), n1(b); v = np.cross(a, b); c = a @ b
    if c < -.9999: return AN.axis(n1(np.cross(a, [1, 0, .1])), np.pi)
    K = A([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def log(R): q = A([AN.quat(r) for r in R]); q = q * np.where(q[:, 3:] < 0, -1, 1); n = np.linalg.norm(q[:, :3], axis=1, keepdims=True); return q[:, :3] / np.maximum(n, 1e-12) * 2 * np.arctan2(n, q[:, 3:])
def exp(v): return A([AN.axis(x / np.linalg.norm(x), np.linalg.norm(x)) if np.linalg.norm(x) > 1e-9 else np.eye(3) for x in np.atleast_2d(v)])
def smooth(R, s):
    if s <= 0 or len(R) < 5: return R
    r = int(np.ceil(s * 3)); w = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); w /= w.sum(); P = np.concatenate([np.repeat(R[:1], r, 0), R, np.repeat(R[-1:], r, 0)]); O = sum(w[k] * P[k:k + len(R)] for k in range(2 * r + 1)); return svd_rot(O) if R.ndim == 3 else O
def resample(D, t0, t1, n):
    """D: dict(L={骨:(m,3,3)}, P=(m,3)) を、コマ番号 t0..t1 の間 n 点に取り直す"""
    x = np.linspace(t0, t1, n); m = len(D['P']); i = np.clip(np.floor(x).astype(int), 0, m - 2); f = x - i
    return dict(P=D['P'][i] * (1 - f)[:, None] + D['P'][i + 1] * f[:, None], L={b: R[i] @ exp(log(np.swapaxes(R[i], 1, 2) @ R[i + 1]) * f[:, None]) for b, R in D['L'].items()})
def fk(D):
    n = len(D['P']); R, X = {'Root': np.repeat(np.eye(3)[None], n, 0)}, {'Root': np.zeros((n, 3))}
    for i, b in enumerate(BONES):
        if PAR[i] < 0: continue
        p = BONES[PAR[i]]; R[b] = R[p] @ D['L'][b]; X[b] = D['P'] if b == 'pelvis' else X[p] + R[p] @ (J[b] - J[p])
    return R, X
def frames(D):
    R, X = fk(D); return [({b: R[b][i] for b in R}, {b: X[b][i] for b in X}, {b: (D['L'][b][i] if b in D['L'] else np.eye(3)) for b in BONES}) for i in range(len(D['P']))]

# ---------- 読む
def read(path, restonly=False):
    """→ rest{骨:(R,x)}, anim{骨:(R[n],x[n])}, 秒。Blender の世界のまま"""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try: bpy.ops.import_scene.fbx(filepath=os.path.abspath(path)) if path.lower().endswith('.fbx') else bpy.ops.import_scene.gltf(filepath=os.path.abspath(path))
    except Exception as e: stop(path, '読み込めません（%s）' % str(e).strip().splitlines()[-1][:160])
    arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
    if not arms: stop(path, '骨組みが入っていません（骨の動きを含めて書き出してください）')
    clean = lambda n: n.split(':')[-1].split('|')[-1].lower(); ar = max(arms, key=lambda o: sum(clean(b.name) in BI for b in o.data.bones)); nm = {clean(b.name): b.name for b in ar.data.bones}
    miss = [b for b in NEED if b not in nm]
    if miss: stop(path, '足りない骨: ' + ', '.join(miss), 'ファイルにある骨: ' + ', '.join(sorted(nm))[:600], 'UE標準の人型の骨名（pelvis, spine_01, thigh_l …）で書き出してください。似た名前への当て推量はしません')
    if restonly: W = A(ar.matrix_world); return {b: (svd_rot((W @ A(ar.data.bones[nm[b]].matrix_local))[None, :3, :3])[0], (W @ A(ar.data.bones[nm[b]].matrix_local))[:3, 3]) for b in nm}, None, 0
    act = list(bpy.data.actions); a = ar.animation_data.action if ar.animation_data and ar.animation_data.action else None
    if a is None: stop(path, '動き（アニメーション）が入っていません' if not act else '動きが骨組みに結び付いていません')
    f0, f1 = a.frame_range; sc = bpy.context.scene; fps = sc.render.fps / sc.render.fps_base; sec = (f1 - f0) / fps; n = int(round(sec * FPS)) + 1
    if n < 5: stop(path, '動きが短すぎます（%d コマ）' % n)
    keep = [b for b in nm if b in BI or b in ('spine_04', 'spine_05', 'neck_02')]; anim = {b: np.zeros((n, 4, 4)) for b in keep}
    for i in range(n):
        f = f0 + i * fps / FPS; k = np.floor(f + 1e-4); sc.frame_set(int(k), subframe=float(np.clip(f - k, 0, .9999))); W = A(ar.matrix_world)
        if i == 0: rest = {b: W @ A(ar.data.bones[nm[b]].matrix_local) for b in keep}
        for b in keep: anim[b][i] = W @ A(ar.pose.bones[nm[b]].matrix)
    return {b: (svd_rot(m[None, :3, :3])[0], m[:3, 3]) for b, m in rest.items()}, {b: (svd_rot(m[:, :3, :3]), m[:, :3, 3]) for b, m in anim.items()}, sec

def retarget(path):
    """休めの姿勢・大きさ・軸の違いを吸収し、うちの骨の局所回転と骨盤の位置[m]へ"""
    rest, an, sec = read(path); note = []; rf = next((f for f in glob.glob(os.path.join(os.path.dirname(os.path.abspath(path)), '_rest.*')) if f.lower().endswith(('.fbx', '.glb'))), None)
    if rf: q = read(rf, True)[0]; rest = {b: q[b] for b in rest if b in q}; an = {b: an[b] for b in rest}; note.append('休めの姿勢は ' + os.path.basename(rf))
    else:   # 形状の無いFBXは、書き出した時の姿勢が休めの姿勢として入ることがある
        P0 = {b: rest[b][1] for b in rest}; e = min(float(n1(P0['lowerarm_' + s] - P0['upperarm_' + s]) @ n1(P0['hand_' + s] - P0['lowerarm_' + s])) for s in 'lr'); w = P0['thigh_l'] - P0['thigh_r']; ax = np.eye(3)[np.abs(w).argmax()]; c0 = (P0['thigh_l'] + P0['thigh_r']) @ ax; H_ = np.linalg.norm(P0['head'] - P0['foot_l'])
        asym = max(np.linalg.norm(P0[b + 'l'] - (P0[b + 'r'] - ax * (2 * (P0[b + 'r'] @ ax) - c0))) for b in ('hand_', 'lowerarm_', 'foot_', 'calf_')) / H_   # 休めの姿勢は左右対称で、ひじがほぼ伸びている
        if max(np.linalg.norm(rest[b][1] - an[b][1][0]) for b in rest) < .002 * H_: note.append('注意: 休めの姿勢が動きの1コマ目と同じ。ひねりが少しずれる恐れ（_rest.fbx があれば解消）')
        if asym > .02 or e < .6: stop(path, '休めの姿勢が入っていません（動きの途中の姿勢が休めとして保存されています）。このまま使うと体がゆがみます', '同じ骨組みの休めの姿勢（TポーズかAポーズ）だけのファイルを motion_in/_rest.fbx として置いてください。1つあれば全部の動きに使います')
    x = {b: v[1] for b, v in rest.items()}; snap = lambda v: np.eye(3)[np.abs(v).argmax()] * np.sign(v[np.abs(v).argmax()])
    left, up = snap(x['thigh_l'] - x['thigh_r']), snap(x['head'] - x['pelvis'])
    if abs(left @ up) > .1: stop(path, '休めの姿勢が立ち姿ではありません（左右と上下の軸を決められない）')
    B = np.stack([left, up, np.cross(left, up)]); rx = {b: B @ v for b, v in x.items()}; leg = lambda q: np.linalg.norm(q['calf_l'] - q['thigh_l']) + np.linalg.norm(q['foot_l'] - q['calf_l']); k = leg(J) / leg(rx)
    for s in 'lr':
        if n1(rx['foot_' + s] - rx['thigh_' + s])[1] > -.85: stop(path, '休めの姿勢の脚が真下を向いていません。動きの1コマ目が休めの姿勢として保存されている恐れがあります（TポーズかAポーズを休めの姿勢にして書き出してください）')
    src = {b: b for b in BONES if b in rest}
    if 'spine_05' in rest: src.update(spine_01='spine_02', spine_02='spine_03', spine_03='spine_05'); note.append('背骨5本→3本')
    if 'neck_02' in rest: note.append('首2本→1本')
    AL = {b: np.eye(3) for b in BONES}; ch = dict(upperarm_='lowerarm_', lowerarm_='hand_', thigh_='calf_', calf_='foot_')   # うちの休めの向き → 相手の休めの向き
    for s in 'lr':
        for a, b in ch.items(): AL[a + s] = between(J[b + s] - J[a + s], rx[b + s] - rx[a + s])
        if all(f'{f}_01_{s}' in rx for f in ('index', 'middle', 'pinky')):
            g = lambda q: AN.frame(q['middle_01_' + s] - q['hand_' + s], np.cross(q['index_01_' + s] - q['pinky_01_' + s], q['middle_01_' + s] - q['hand_' + s])); AL['hand_' + s] = g(rx) @ g(J).T
        else: AL['hand_' + s] = AL['lowerarm_' + s]
        if 'ball_' + s in rx: q = lambda d: A([d[0], 0, d[2]]); AL['foot_' + s] = AL['ball_' + s] = between(q(J['ball_' + s] - J['foot_' + s]), q(rx['ball_' + s] - rx['foot_' + s]))
        for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            L_ = [f'{f}_0{i}_{s}' for i in (1, 2, 3)]
            if not all(b in rx for b in L_): continue
            prev = AL['hand_' + s]
            for i, b in enumerate(L_):
                if i < 2: c = L_[i + 1]; prev = between(prev @ (J[c] - J[b]), rx[c] - rx[b]) @ prev
                AL[b] = prev
    n = len(an['pelvis'][0]); W = {b: (B @ (an[q][0] @ rest[q][0].T) @ B.T) @ AL[b] for b, q in src.items()}
    base = AN.solve(AN.BASE)[2]; L = {}; no = [b for b in BONES if b not in src and b != 'Root']
    if no: note.append('無い骨は中立で補った: ' + ', '.join(sorted({b.split('_')[0] if b in FING else b for b in no})))
    R = {'Root': np.repeat(np.eye(3)[None], n, 0)}
    for i, b in enumerate(BONES):
        if PAR[i] < 0: continue
        p = BONES[PAR[i]]; L[b] = np.swapaxes(R[p], 1, 2) @ W[b] if b in W else np.repeat(base[b][None], n, 0); R[b] = R[p] @ L[b]
    # 骨盤: 股関節の中点で合わせる（骨盤の骨の置き場は骨格ごとに違う）
    hip = ((an['thigh_l'][1] + an['thigh_r'][1]) / 2) @ B.T; hr = (rx['thigh_l'] + rx['thigh_r']) / 2; mid = (J['thigh_l'] + J['thigh_r']) / 2; H = (hip - hr) * k + mid; return dict(L=L, P=H - R['pelvis'] @ (mid - J['pelvis'])), dict(sec=sec, scale=k, note=note, frames=n)

# ---------- 整える
def heading(D, travel):
    """正面を +Z に。進む動きは進む向き、それ以外は骨盤の向き"""
    R, X = fk(D); d = X['pelvis'][-1] - X['pelvis'][0]; v = d if travel and np.hypot(d[0], d[2]) > .8 else R['pelvis'][:, :, 2].mean(0); Y = AN.Ry(-np.arctan2(v[0], v[2])); D['L']['pelvis'] = Y @ D['L']['pelvis']; D['P'] = (D['P'] - D['P'][0] * [1, 0, 1]) @ Y.T; return D
def posef(D):
    """姿勢の比べ用: 主な関節の、骨盤から見た位置"""
    _, X = fk(D); return np.concatenate([X[b] - X['pelvis'] for b in ('hand_l', 'hand_r', 'foot_l', 'foot_r', 'head', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r')] + [X['pelvis'][:, 1:2]], 1)
def close(D):
    """端の差を全体へ少しずつ配って、頭と終わりをつなぐ"""
    w = np.linspace(-.5, .5, len(D['P']))
    for b, R in D['L'].items():
        e = log((R[-1].T @ R[0])[None])[0]; R = R @ exp(e[None] * w[:, None]) if np.linalg.norm(e) > 1e-6 else R.copy(); R[-1] = R[0]; D['L'][b] = R
    D['P'] = D['P'] + (D['P'][0] - D['P'][-1]) * w[:, None]; D['P'][-1] = D['P'][0]; return D
def foot_target(s, z, y, fp, w, yaw):
    """接地の基準点 → 足首の位置と足の回転（anims.solve と同じ決まり）"""
    yw = AN.Ry(np.radians(yaw)); fr = yw @ AN.Rx(np.radians(fp)); f = A([w, y, z]); fo, ba = J['foot_' + s], J['ball_' + s]
    if fp > 0: t = f + yw @ A([0, ba[1], ba[2] - fo[2]]) + fr @ (fo - ba)
    elif fp < 0: t = f + yw @ A([0, 0, -.035]) - fr @ A([0, -AN.ANK, -.035])
    else: t = f + [0, AN.ANK, 0]
    return t, fr, (fr @ AN.Rx(-np.radians(fp * .9)) if fp > 0 else fr)
def setleg(D, s, T, F, Bl):
    """足首の目標へ脚を合わせ直す。膝の向きは元の動きに寄せる"""
    R, X = fk(D); r1, r2, n0 = AN.REST['leg' + s]; th, ca, fo, ba = 'thigh_' + s, 'calf_' + s, 'foot_' + s, 'ball_' + s
    for i in range(len(T)):
        kn = X[ca][i] - (X[th][i] + X[fo][i]) / 2; pole = n1((kn / .1 if np.linalg.norm(kn) > .005 else 0 * kn) + .35 * F[i][:, 2]); m, e, n = AN.two(X[th][i], T[i], np.linalg.norm(r1), np.linalg.norm(r2), pole); a = AN.frame(m - X[th][i], n) @ AN.frame(r1, n0).T; b = AN.frame(e - m, n) @ AN.frame(r2, n0).T; D['L'][th][i] = R['pelvis'][i].T @ a; D['L'][ca][i] = a.T @ b; D['L'][fo][i] = b.T @ F[i]; D['L'][ba][i] = F[i].T @ Bl[i]
    return D
def lower(D, T, loop):
    """脚が届かない所は腰をなめらかに落とす"""
    _, X = fk(D); LL = AN.LEG * .992; d = np.zeros(len(D['P']))
    for s in 'lr': q = X['thigh_' + s] - T[s]; d = np.maximum(d, q[:, 1] - np.sqrt(np.maximum(1e-6, LL * LL - q[:, 0] ** 2 - q[:, 2] ** 2)))
    w = 3; q = np.maximum(d[:-1] if loop else d, 0); pad = lambda v: np.pad(v, w, mode='wrap' if loop else 'edge'); q = np.max([pad(q)[k:k + len(q)] for k in range(2 * w + 1)], 0)
    for _ in range(2): q = np.mean([pad(q)[k:k + len(q)] for k in range(2 * w + 1)], 0)
    q = np.concatenate([q, q[:1]]) if loop else q; D['P'] = D['P'] - q[:, None] * [0, 1, 0]; return D, float(max(d.max(), 0))
def feet_fix(D, loop):
    """立って行う動き: 着いている足を留め、床の高さを合わせる"""
    import motion_qc as Q; R, X = fk(D); n = len(D['P']); lo = {s: np.min([(X[b + s] + R[b + s] @ o)[:, 1] for b, o in Q.PTS.values()], 0) for s in 'lr'}; floor = np.percentile(np.minimum(lo['l'], lo['r']), 20); D['P'] = D['P'] - [0, floor, 0]; R, X = fk(D); T, F, Bl = {}, {}, {}; moved = 0.; K = np.arange(n)
    for s in 'lr':
        a = X['foot_' + s].copy(); v = np.linalg.norm(np.gradient(a[:, [0, 2]], axis=0), axis=1) * FPS; on = (lo[s] - floor < .03) & (v < .30); G = R['foot_' + s].copy(); ta = a.copy(); w = np.zeros(n); e = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]])))
        for i, j in zip(e[::2], e[1::2] - 1):
            if j - i < 3: continue
            c = np.median(a[i:j + 1], 0); f = svd_rot(G[i:j + 1].mean(0)[None])[0]; f = AN.Ry(np.arctan2(f[0, 2], f[2, 2])); c[1] = AN.ANK; u = np.clip(np.minimum(K - i + 5 if i > 0 else 5, j - K + 5 if j < n - 1 else 5) / 5., 0, 1) * np.ones(n); u = u * u * (3 - 2 * u); moved = max(moved, np.linalg.norm(a[i:j + 1][:, [0, 2]] - c[[0, 2]], axis=1).max()); m = u > w; ta[m] = (a * (1 - u[:, None]) + c * u[:, None])[m]; G[m] = svd_rot(R['foot_' + s] * (1 - u)[:, None, None] + f * u[:, None, None])[m]; w = np.maximum(w, u)
        q = np.min([(ta + G @ (J[b + s] - J['foot_' + s] + o))[:, 1] for b, o in Q.PTS.values()], 0); ta[:, 1] += np.maximum(0, -q); T[s], F[s] = ta, G; Bl[s] = svd_rot(G @ (np.swapaxes(R['foot_' + s], 1, 2) @ R['ball_' + s]) * (1 - w)[:, None, None] + G * w[:, None, None])
        if loop:   # 端の差は、最後の数コマで合わせる（着いたまま端をまたぐ足は中央値が同じなので差は無い）
            u = np.clip((K - (n - 7)) / 6., 0, 1)[:, None]; T[s] = T[s] + (T[s][0] - T[s][-1]) * u; F[s][-1], Bl[s][-1] = F[s][0], Bl[s][0]
    D, _ = lower(D, T, loop)
    for s in 'lr': D = setleg(D, s, T[s], F[s], Bl[s])
    return D, moved
def cycle(D):
    """歩き・走り: 1周期の長さ（コマ）と一致度"""
    _, X = fk(D); z = (X['foot_l'] - X['foot_r'])[:, 2] + 2 * (X['foot_l'] - X['foot_r'])[:, 1]; z = z - z.mean(); n = len(z); lo, hi = int(.25 * FPS), min(int(1.7 * FPS), n - 4)
    if z.std() < .01 or hi - lo < 4: return None
    ac = A([np.corrcoef(z[:-k], z[k:])[0, 1] for k in range(lo, hi)]); pk = [i for i in range(1, len(ac) - 1) if ac[i] > ac[i - 1] and ac[i] >= ac[i + 1] and ac[i] > .5]
    if not pk: return None
    i = next(i for i in pk if ac[i] > max(ac[q] for q in pk) - .12); a, b, c = ac[i - 1:i + 2]; return lo + i + .5 * (a - c) / (a - 2 * b + c + 1e-12), float(ac[i])
def peak(X, kind):
    if kind == 'pelvis': return int(np.argmin([x['pelvis'][1] for x in X]))
    P = A([[x[kind + '_' + s] - x['pelvis'] for s in 'lr'] for x in X]); e = P[:, :, 2] - P[:1, :, 2]; return int(np.unravel_index(e.argmax(), e.shape)[0])
def load(name, path, verbose=True):
    """→ CL の1件(dur, loop, fr, gait…) と報告"""
    c = AN.CL[name]; js = os.path.join(os.path.dirname(os.path.abspath(path)), name + '.json'); sp = json.load(open(js)) if os.path.exists(js) else {}; D, rep = retarget(path); isg = bool(c.get('gait')); D = heading(D, isg); n = len(D['P']); out = dict(c)
    if not sp.get('source') or not sp.get('license'): rep['note'].append('出どころ・利用条件が未記入（%s.json の source / license）' % name)
    a = float(sp.get('start', 0)) * FPS; b = min(n - 1, float(sp['end']) * FPS if 'end' in sp else n - 1)
    if b - a < 6: stop(path, 'start/end の区間が短すぎます')
    D = resample(D, a, b, int(round(b - a)) + 1); sm = float(sp.get('smooth', .8)); D = dict(P=smooth(D['P'], sm), L={q: smooth(R, sm) for q, R in D['L'].items()}); n = len(D['P'])
    if isg:
        G = dict(AN.GP); G.update(AN.GAITS[name]); y = cycle(D)
        if y is None: stop(path, '歩きの1周期を見つけられません。同じ調子で3歩以上続く区間を start/end で指定してください')
        per, q = y; x = np.arange(n); P = D['P'].copy(); tx, tz = np.polyfit(x, P[:, 0], 1), np.polyfit(x, P[:, 2], 1); P[:, 0] -= np.polyval(tx, x); P[:, 2] -= np.polyval(tz, x); v0 = tz[0] * FPS; D['P'] = P; _, X = fk(D); z = (X['foot_l'] - X['pelvis'])[:, 2]; ip0 = np.ptp(z) < .35 * G['stride']; h = X['foot_l'][:, 1]; best = None; F = posef(D)
        ph = z if not ip0 else np.concatenate([[0], -np.diff(h)])   # 左足が一番前（足踏みは、降りてくる所）＝着く時刻
        for st in range(1, int(n - 1 - per) + 1):
            if ph[st] < ph[max(0, st - 3):st + 4].max() - 1e-9 or ph[st] < np.percentile(ph, 80): continue
            s_ = float(np.linalg.norm(F[st] - F[min(int(round(st + per)), n - 1)])); best = min(best, (s_, st)) if best else (s_, st)
        if best is None: stop(path, '左足の着地から始まる1周期が取れません（区間を長くしてください）')
        st = best[1]; dur = per / FPS; N = max(2, int(round(dur * (60 if dur < .7 else FPS))) + 1); C = close(resample(D, st, min(st + per, n - 1), N)); _, X = fk(C); walk = np.ptp((X['foot_l'] - X['pelvis'])[:, 2]); ip = ip0 or bool(sp.get('in_place_steps')); h = X['foot_l'][:-1, 1]; duty = G['duty'] if ip else .5 * G['duty'] + .5 * float(np.clip((h < h.min() + .025).mean(), .22, .72)); new = dict(dur=dur, duty=duty)
        if not ip: new['stride'] = float(np.clip((v0 if v0 > .3 else walk / (duty * dur)) * dur * duty, .5 * G['stride'], 1.6 * G['stride']))
        rep['note'].append('その場足踏み: 歩幅は手作りの値' if ip else '歩幅は動きから'); g_ = {**G, **new}; T, Ft, Bl = {}, {}, {}
        for s, o in (('l', 0), ('r', .5)): q_ = [foot_target(s, *AN.foot(i / (N - 1) + o, g_), AN.SGN[s] * g_['width'], AN.SGN[s] * g_['yaw']) for i in range(N)]; T[s], Ft[s], Bl[s] = (A([u[k] for u in q_]) for k in range(3))
        C['P'][:, [0, 2]] -= (C['P'][:-1].mean(0) - J['pelvis'])[[0, 2]]; C, dn = lower(C, T, True)
        for s in 'lr': C = setleg(C, s, T[s], Ft[s], Bl[s])
        AN.GAITS[name].update(new); out.update(dur=dur, gait=AN.GAITS[name], loop=True); rep.update(period=dur, match=q, stride=g_['stride'], duty=duty, lowered_cm=dn * 100); D = C
    elif c['loop']:
        F = posef(D); V = np.gradient(F, axis=0); lo, hi = int(max(.6, .4 * c['dur']) * FPS), int(1.8 * c['dur'] * FPS); st, e = 0, n - 1
        if 'end' not in sp and n > lo + 8:   # 頭と終わりの姿勢と勢いが最も似た区間
            best = None
            for i in range(0, n - lo, 2): j = np.arange(i + lo, min(n, i + hi)); s_ = np.linalg.norm(F[j] - F[i], axis=1) + 4 * np.linalg.norm(V[j] - V[i], axis=1); k = int(s_.argmin()); best = min(best, (s_[k], i, int(j[k]))) if best else (s_[k], i, int(j[k]))
            _, st, e = best
        D['P'][:, [0, 2]] -= D['P'][st:e + 1].mean(0)[[0, 2]] - J['pelvis'][[0, 2]]; D = close(resample(D, st, e, e - st + 1)); D, mv = feet_fix(D, True); out['dur'] = (e - st) / FPS; rep.update(cut=[(a + st) / FPS, (a + e) / FPS], feet_moved_cm=mv * 100)
    else:
        D['P'][:, [0, 2]] -= D['P'][0, [0, 2]] - J['pelvis'][[0, 2]]; D, mv = feet_fix(D, False); rep['feet_moved_cm'] = mv * 100
        if name in STRIKE:   # 当たる時刻と全体の長さはゲーム側の決まりに合わせる
            T0, fr0 = AN.sample(name); N = len(fr0); i0 = peak([f[1] for f in fr0], STRIKE[name]); h1 = float(sp['hit']) * FPS - a if 'hit' in sp else peak([f[1] for f in frames(D)], STRIKE[name]); lead = min(h1, i0 * 1.6); tail = min(n - 1 - h1, (N - 1 - i0) * 1.6); A_ = resample(D, h1 - lead, h1, i0 + 1); B_ = resample(D, h1, h1 + tail, N - i0); D = dict(P=np.concatenate([A_['P'], B_['P'][1:]]), L={q: np.concatenate([A_['L'][q], B_['L'][q][1:]]) for q in D['L']}); rep['hit'] = [h1 / FPS, i0 / (N - 1) * c['dur']]
        else: out['dur'] = float(np.clip((n - 1) / FPS, .6 * c['dur'], 1.6 * c['dur'])); D = resample(D, 0, n - 1, int(round(out['dur'] * FPS)) + 1)
    out['fr'] = frames(D); rep['dur'] = out['dur']
    if verbose: print(f'[motion_in] {name}: ' + json.dumps(rep, ensure_ascii=False, default=lambda v: round(float(v), 3)))
    return out, rep
def install():
    done = []
    for f in sorted(glob.glob(DIR + '/*.fbx') + glob.glob(DIR + '/*.glb')):
        n = os.path.splitext(os.path.basename(f))[0]
        if n not in AN.CL: stop(f, 'クリップ名がありません。使える名前: ' + ', '.join(sorted(AN.CL)))
        AN.CL[n], _ = load(n, f); done.append(n)
    return done

# ---------- 口の確かめ
def export_fbx(name, path, scale=1., arm=0., yup=False, norest=False, seq=None):
    """うちの動きを、大きさ・休めの腕の角度・骨の軸・上向き軸を変え、余分なねじり骨を足した別の骨組みとして書き出す"""
    import bpy; from mathutils import Matrix
    T, fr = seq or AN.sample(name); n = len(fr); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.fps = 60 if (n - 1) / T[-1] > 45 else 30; sc.frame_start = 1; sc.frame_end = n; C = A([[1, 0, 0], [0, 0, -1], [0, 1, 0.]])   # うち(Y上) → Blender(Z上)
    Q = {b: np.eye(3) for b in BONES}; RR, XX = {}, {}; kid = {}; rng = np.random.default_rng(3); last = {}
    for s in 'lr': Q['upperarm_' + s] = AN.Rz(np.radians(-arm if s == 'l' else arm))
    for i, b in enumerate(BONES): p = BONES[PAR[i]] if PAR[i] >= 0 else None; RR[b] = RR[p] @ Q[b] if p else np.eye(3); XX[b] = (XX[p] + RR[p] @ (J[b] - J[p])) if p else np.zeros(3); kid.setdefault(p, []).append(b)
    ad = bpy.data.armatures.new('root'); ob = bpy.data.objects.new('root', ad); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT')
    for i, b in enumerate(BONES):
        if b == 'Root': continue
        e = ad.edit_bones.new(b); h = C @ XX[b] * scale; k = kid.get(b); d = C @ (XX[k[0]] - XX[b]) if k else A([0, -.03, 0]); d = d if np.linalg.norm(d) > .005 else A([0, 0, .03]); e.head = h; e.tail = h + n1(d) * .04 * scale; e.roll = float(rng.uniform(-1, 1))
        if PAR[i] > 0: e.parent = ad.edit_bones[BONES[PAR[i]]]
    for s in 'lr': e = ad.edit_bones.new('lowerarm_twist_01_' + s); q = ad.edit_bones['lowerarm_' + s]; e.head = q.head; e.tail = q.tail; e.parent = q
    bpy.ops.object.mode_set(mode='OBJECT'); rest = {b.name: b.matrix_local.copy() for b in ad.bones}
    for b in ob.pose.bones: b.rotation_mode = 'QUATERNION'; b.keyframe_insert('rotation_quaternion', frame=0)
    ob.pose.bones['pelvis'].keyframe_insert('location', frame=0)
    for i, (R, X, _) in enumerate(fr):
        W = {}
        for j, b in enumerate(BONES):
            if b == 'Root': continue
            m = np.eye(4); m[:3, :3] = C @ (R[b] @ RR[b].T) @ C.T @ A(rest[b])[:3, :3]; m[:3, 3] = C @ X[b] * scale; W[b] = Matrix(m.tolist()); pb = ob.pose.bones[b]; p = BONES[PAR[j]]
            loc = rest[b].inverted() @ W[b] if p == 'Root' else (rest[p].inverted() @ rest[b]).inverted() @ (W[p].inverted() @ W[b]); q = loc.to_quaternion()
            if b in last and q.dot(last[b]) < 0: q.negate()
            last[b] = q.copy(); pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=i + 1)
            if b == 'pelvis': pb.location = loc.to_translation(); pb.keyframe_insert('location', frame=i + 1)
    sc.frame_set(1 if norest else 0); kw = dict(axis_forward='-Z', axis_up='Y') if yup else dict(axis_forward='X', axis_up='Z'); bpy.ops.export_scene.fbx(filepath=path, object_types={'ARMATURE'}, add_leaf_bones=False, bake_anim=True, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False, bake_anim_simplify_factor=0., use_armature_deform_only=False, **kw); return fr
def selftest(L):
    import tempfile; d = tempfile.mkdtemp(dir=AN.geo.TMP); JB = [b for b in BONES if b != 'Root']; worst = 0
    for name in L:
        for tag, kw in (('同じ骨格', dict()), ('大きさ1.13倍・腕の休め25度違い・上向き軸違い', dict(scale=1.13, arm=25., yup=True))):
            f = f'{d}/{name}.fbx'; fr = export_fbx(name, f, **kw); D, rep = retarget(f); _, X = fk(D); st = (len(fr) - 1) / (len(D['P']) - 1); n = len(D['P']) if abs(st - round(st)) < 1e-6 else 1; st = int(round(st)); E = A([[np.linalg.norm(X[b][i] - fr[i * st][1][b]) for b in JB] for i in range(n)]) * 100; j = np.unravel_index(E.argmax(), E.shape); worst = max(worst, E.max()); print(f'{name:10s} {tag}: コマ {len(fr)}→{len(D["P"])} 比べた数 {n}  ずれ 平均 {E.mean():.3f}cm 最大 {E.max():.3f}cm ({JB[j[1]]})  {" / ".join(rep["note"])}', flush=True)
    # 通しの確かめ: 前へ進みながら4周ぶん歩いた動き／その場の動きを丸ごと受け口に通す
    import motion_qc as Q
    for name, go in (('walk_old2', True), ('walk_old2', False), ('talk2', False), ('swing2h', False)):
        c = AN.CL[name]; T, fr = AN.sample(name); m = len(fr) - 1; rp = 4 if c.get('gait') else 2 if c['loop'] else 1; v = c['speed']() if go else 0; sq = [(R, {b: x + [0, 0, v * (k * m + i) * T[1]] for b, x in X.items()}, Lo) for k in range(rp) for i, (R, X, Lo) in enumerate(fr[:m])] + ([fr[-1]] if rp == 1 else []); f = f'{d}/{name}.fbx'; export_fbx(name, f, scale=1.13, arm=25., yup=True, seq=(np.arange(len(sq)) * T[1], sq)); g0 = dict(AN.GAITS.get(name, {})); o, rep = load(name, f, False)
        q = Q.test(name, o['fr'], np.linspace(0, o['dur'], len(o['fr'])), c=o); print(f'通し {name}{"（前進）" if go else ""}: 長さ {c["dur"]:.2f}→{o["dur"]:.3f}秒' + (f' 歩幅 {g0["stride"]:.2f}→{rep["stride"]:.2f}m' if g0 else '') + (f' 当たり {rep["hit"][0]:.2f}→{rep["hit"][1]:.2f}秒' if 'hit' in rep else ''), {k: round(q[k], 1) for k in Q.LIM if k in q}, flush=True)
        if g0: AN.GAITS[name].clear(); AN.GAITS[name].update(g0)
    f = f'{d}/walk_old.fbx'; export_fbx('walk_old', f, norest=True)
    try: retarget(f); print('休め無しの検知: 失敗（止まらなかった）'); worst = 99.
    except Bad as e: print('休め無しのファイルは止まる: 確認')
    return worst
if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--selftest': w = selftest(a[1].split(',') if len(a) > 1 else ['walk_old', 'run_mad', 'talk2', 'swing2h', 'bow']); print('最大 %.3f cm' % w); sys.exit(0 if w < .5 else 1)
    for f in a:
        n = os.path.splitext(os.path.basename(f))[0]
        if n not in AN.CL: stop(f, 'クリップ名がありません。使える名前: ' + ', '.join(sorted(AN.CL)))
        import motion_qc as Q; o0 = Q.test(n); c, _ = load(n, f); o = Q.test(n, c['fr'], np.linspace(0, c['dur'], len(c['fr'])), c=c); print('手作り ' + Q.line(n, o0)); print('取込み ' + Q.line(n, o))
