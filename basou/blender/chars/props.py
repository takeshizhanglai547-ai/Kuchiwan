"""小物: 眼鏡・帽子・ヘルメット・箱"""
import numpy as np, geo
from core import Part
from human import BI
from paint import ss
import paint as PT
from hair import headmap
from prev import normals, tri

def rigid(n, bone, H=None): W = np.zeros((n, len(BI))); W[:, BI[bone]] = 1; return W
def tube(path, r, n=5, closed=False, sq=None):
    P = np.array(path, float); m = len(P); T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.array([0, 0, 1.]) if abs(T[:, 2]).mean() < .8 else np.array([0, 1., 0]); v = []
    for p, t in zip(P, T):
        a = np.cross(up, t); a /= np.linalg.norm(a); b = np.cross(t, a)
        for i in range(n): th = 2 * np.pi * i / n; v.append(p + r * (np.cos(th) * a + np.sin(th) * b * (sq or 1)))
    f = [[i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j] for i in range(m if closed else m - 1) for j in range(n)]; return np.array(v), np.array(f)
def join(l): V, F, o = [], [], 0; [(V.append(v), F.append(f + (sum(len(q) for q in V[:-1])))) for v, f in l]; return np.concatenate(V), np.concatenate(F)
def box(c, s, R=np.eye(3), bev=.15):
    s = np.array(s) / 2; g = [-1, -1 + bev, 1 - bev, 1]; v, f = [], []; q = np.array([[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], float); return q * s @ np.asarray(R).T + c, np.array([[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]])
def outward(v, f, c=None):
    c = v.mean(0) if c is None else c; t = tri(f); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); return f[:, ::-1] if (fn * (v[t].mean(1) - c)).sum() < 0 else f
def solid(col, rough=.5, metal=0., var=None):
    def p(x, V): c = V.get(var, col) if var else col; return dict(col=np.tile(PT.C(c), (x.n, 1)) * (1 + .05 * PT.fbm(x.P, 60, 2))[:, None] * (.55 + .45 * np.clip(x.ao, 0, 1))[:, None], rough=rough, metal=metal, skin=0)
    return p

def glasses(H, r=.0235, thick=.0013, lod=(360, 0), round_=True, col='#3a3028', metal=.0, drop=.003, paint=None):
    e = [H.V[np.unique(H.group('helper-%s-eye' % s))].mean(0) for s in 'lr']; f, _ = H.island('head'); hv = H.V[np.unique(f)]; L = []; lens = []
    zmax = 0
    for c in e: d = np.hypot(hv[:, 0] - c[0], hv[:, 1] - c[1] + drop); m = d < r * 1.05; zmax = max(zmax, hv[m & (np.abs(hv[:, 0]) > .012), 2].max())
    z = zmax + .0025; ears = headmap(H)([[.84, 7.42, .55]])[0]
    for c in e:
        s = np.sign(c[0]); n = 18; th = np.linspace(0, 2 * np.pi, n, endpoint=False); sx = 1.0 if round_ else 1.12; sy = 1.0 if round_ else .72; p = np.stack([c[0] + r * sx * np.cos(th), c[1] - drop + r * sy * np.sin(th), z - .004 * np.maximum(0, s * np.cos(th)) * 1.0], 1); L.append(tube(p, thick, 5, True)); k = np.concatenate([[p.mean(0) + [0, 0, .001]], p]); lens.append((k, np.array([[0, 1 + i, 1 + (i + 1) % n, 1 + (i + 1) % n] for i in range(n)])))
        a = np.array([c[0] + s * r * sx, c[1] - drop + .004, z - .004]); b = np.array([s * (abs(ears[0]) + .004), ears[1] + .004, ears[2]]); L.append(tube(np.array([a, a + [s * .006, .001, -.004], [b[0], (a[1] + b[1]) / 2 + .002, (a[2] + b[2]) / 2 + .02], b, b + [-.002 * s, -.02, -.018]]), thick * .9, 4))
    x0 = abs(e[0][0]) - r * (1 if round_ else 1.12); y = e[0][1] - drop + .004; L.append(tube(np.array([[-x0, y, z], [-x0 * .4, y + .004, z + .003], [x0 * .4, y + .004, z + .003], [x0, y, z]]), thick, 4)); v, f = join(L); p = Part('glasses', v, f, rigid(len(v), 'head'), paint or solid(col, .35, metal), lod, sub=False, density=.12, uv=v[:, :2] * [1, .5]); lv, lf = join(lens); return p, (lv, tri(lf))

def lathe(H, prof, c=(0, 7.75, .42), scale=(1, 1), nseg=22, rad=None, tilt=0., name='hat', paint=None, lod=(320, 60), density=.55, mod=None, arc=None, W=None, sub=True):
    """prof=[(半径倍率, 高さ[基準dm])]。頭の断面楕円に沿う回転体"""
    hm = headmap(H); C = hm(c)[0]; k = np.linalg.norm(hm([0, 8.75, .42])[0] - C); rx, rz = (np.linalg.norm(hm([.76, 7.75, .42])[0] - C), np.linalg.norm(hm([0, 7.75, 1.47])[0] - C)) if rad is None else rad; v = []; th = np.linspace(-np.pi, np.pi, nseg, endpoint=False)
    for j, (r, y) in enumerate(prof):
        p = np.stack([np.sin(th) * rx * scale[0] * r, np.full(nseg, (y - c[1]) * k), np.cos(th) * rz * scale[1] * r], 1)
        if mod: p = mod(j, th, p, k)
        v.append(p)
    v = np.concatenate(v); a = np.radians(tilt); R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]); v = v @ R.T + C; f = np.array([[j * nseg + i, j * nseg + (i + 1) % nseg, (j + 1) * nseg + (i + 1) % nseg, (j + 1) * nseg + i] for j in range(len(prof) - 1) for i in range(nseg)])
    if arc is not None: ct = (th[f[:, 0] % nseg] + np.pi / nseg); f = f[arc(ct, f[:, 0] // nseg)]
    f = outward(v, f, C); at = dict(j=np.repeat(np.arange(len(prof)), nseg).astype(float), th=np.tile(th, len(prof)), l=v - C); return Part(name, v, f, rigid(len(v), 'head') if W is None else W(v), paint, lod, attr=at, key=lambda V, g, A: (lambda q: q)(_wk(g, nseg, A)), density=density, cc=sub, sub=sub)
def _wk(f, n, A): t = A['th'][f]; k = np.zeros(f.shape, int); w = np.ptp(t, 1) > np.pi; k[w] = (t[w] < 0); return k
def brim(H, y=7.72, out=.7, drop=.12, width=75, r0=1.05, scale=(1, 1), name='brim', paint=None, lod=(90, 24), tilt=0., curve_=.12, c=(0, 7.75, .42), thick=.0035, density=.4):
    """前つば"""
    hm = headmap(H); C = hm(c)[0]; k = np.linalg.norm(hm([0, 8.75, .42])[0] - C); rx, rz = np.linalg.norm(hm([.76, 7.75, .42])[0] - C) * scale[0], np.linalg.norm(hm([0, 7.75, 1.47])[0] - C) * scale[1]; w = np.radians(width); th = np.linspace(-w, w, 11); V = []
    for lay in (0, 1):
        for t in (0, .5, 1):
            e = out * np.cos(th / w * np.pi / 2) ** .6 * t; x = np.sin(th) * rx * r0; z = np.cos(th) * rz * r0 + e * k; yy = (y - c[1]) * k - drop * k * t * t - curve_ * k * (np.sin(th) ** 2) * (.3 + .7 * t) - lay * thick; V.append(np.stack([x, yy, z], 1))
    v = np.concatenate(V); n = 11; g = lambda l, j, i: l * 3 * n + j * n + i; f = [[g(l, j, i), g(l, j, i + 1), g(l, j + 1, i + 1), g(l, j + 1, i)] for l in (0, 1) for j in range(2) for i in range(n - 1)]; f = [q if a < 2 * (n - 1) else q[::-1] for a, q in enumerate(f)]; f += [[g(0, 2, i), g(0, 2, i + 1), g(1, 2, i + 1), g(1, 2, i)] for i in range(n - 1)]; f = np.array(f); fn = np.cross(v[f[0][1]] - v[f[0][0]], v[f[0][2]] - v[f[0][0]]); f = f if fn[1] > 0 else f[:, ::-1]; a = np.radians(tilt); R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]); v = v @ R.T + C
    key = np.repeat([0] * (2 * (n - 1)) + [1] * (2 * (n - 1)) + [2] * (n - 1), 4).reshape(-1, 4); return Part(name, v, f, rigid(len(v), 'head'), paint, lod, key=key, density=density)
