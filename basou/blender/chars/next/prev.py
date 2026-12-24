"""ras.c のPython側。uvラスタと高速プレビュー（Y上・+Z前, m, UVはv下向き）"""
import ctypes, os, subprocess, numpy as np
from PIL import Image
SO = os.environ.get('RAS_SO', '/tmp/claude-0/s/591176821164/scratchpad/H2/ras.so')
_src = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ras.c')
if not os.path.exists(SO) or os.path.getmtime(SO) < os.path.getmtime(_src):
    subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', SO, _src, '-lm'])
L = ctypes.CDLL(SO); P = ctypes.c_void_p
class Mat(ctypes.Structure):
    _fields_ = [('col', P), ('nrm', P), ('orm', P)] + [(k, ctypes.c_int) for k in ('w', 'h', 'nw', 'nh', 'ow', 'oh')] + [('base', ctypes.c_float * 4), ('rough', ctypes.c_float)]
ptr = lambda a: a.ctypes.data_as(P)
L.render.argtypes = [ctypes.c_int, ctypes.c_int, P, P, ctypes.c_int, P, P, P, P, ctypes.c_int, P, P, P, P, ctypes.c_float, ctypes.c_float, ctypes.c_int, P, P, P, P]
L.uvras.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int, P, P, P]

def uvras(W, H, triuv):
    uv = np.ascontiguousarray(triuv, np.float32).reshape(-1, 6); tid = np.zeros((H, W), np.int32); bc = np.zeros((H, W, 3), np.float32)
    L.uvras(W, H, len(uv), ptr(uv), ptr(tid), ptr(bc)); return tid, bc

def normals(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v, float)
    for i in range(3): np.add.at(n, t[:, i], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-20)

def tangents(v, n, uv, t):
    """glTF 規約（UVはv下向き, bitangent = cross(n,t)*w, +V上向きの法線マップ）"""
    e1, e2 = v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]; d1, d2 = uv[t[:, 1]] - uv[t[:, 0]], uv[t[:, 2]] - uv[t[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; s = np.where(det < 0, -1., 1.)
    T = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * s[:, None]; B = (e2 * d1[:, :1] - e1 * d2[:, :1]) * s[:, None]
    tt, bb = np.zeros((len(v), 3)), np.zeros((len(v), 3))
    for i in range(3): np.add.at(tt, t[:, i], T); np.add.at(bb, t[:, i], B)
    tt -= n * (tt * n).sum(1, keepdims=True); l = np.linalg.norm(tt, axis=1, keepdims=True); bad = l[:, 0] < 1e-12
    tt = tt / np.maximum(l, 1e-20); tt[bad] = np.cross(n[bad], [0.3, .9, .1]); tt[bad] /= np.linalg.norm(tt[bad], axis=1, keepdims=True) + 1e-20
    w = np.where((np.cross(n, tt) * bb).sum(1) < 0, 1., -1.)   # v下向き → 上向きBに反転
    return np.concatenate([tt, w[:, None]], 1)

def look(eye, at, fov, asp, near=.01):
    eye, at = np.array(eye, float), np.array(at, float); f = at - eye; f /= np.linalg.norm(f); s = np.cross(f, [0, 1, 0]); s /= np.linalg.norm(s); u = np.cross(s, f)
    V = np.eye(4); V[0, :3], V[1, :3], V[2, :3] = s, u, -f; V[:3, 3] = -V[:3, :3] @ eye; k = 1 / np.tan(np.radians(fov) / 2)
    Pm = np.array([[k / asp, 0, 0, 0], [0, k, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0]]); return Pm @ V

def render(parts, eye, at, fov=30, w=640, h=800, ss=2, sun=(-.45, .75, .55), sunI=4.2, amb=.75, sm=2048, ground=True, path=None):
    """parts: dict(v,t,uv?,n?,tan?,color?,tex?,nrm?,orm?,rough?)  tex等は uint8 HxWx4"""
    Vs, Ns, Ts, Us, Is, Ms, mats, keep, off = [], [], [], [], [], [], [], [], 0
    if ground:
        c = np.array([at[0], 0, at[2]]); g = 12; y0 = ground if not isinstance(ground, bool) else 0
        parts = parts + [dict(v=np.array([[-g, y0, -g], [g, y0, -g], [g, y0, g], [-g, y0, g]], float) + [c[0], 0, c[2]], t=np.array([[0, 2, 1], [0, 3, 2]]), color=(.33, .31, .28), rough=.9)]
    for p in parts:
        v = np.asarray(p['v'], float); t = np.asarray(p['t']); uv = np.asarray(p.get('uv', np.zeros((len(v), 2)))); n = p.get('n'); n = normals(v, t) if n is None else n
        tan = p.get('tan'); tan = tangents(v, n, uv, t) if tan is None else tan
        Vs.append(v); Ns.append(n); Ts.append(tan); Us.append(uv); Is.append(t + off); off += len(v); Ms.append(np.full(len(t), len(mats)))
        m = Mat(); m.rough = p.get('rough', .6); m.base = (ctypes.c_float * 4)(*p.get('color', (1, 1, 1)), 1)
        for k, a, b in (('tex', 'col', ('w', 'h')), ('nrm', 'nrm', ('nw', 'nh')), ('orm', 'orm', ('ow', 'oh'))):
            if p.get(k) is not None:
                im = np.ascontiguousarray(p[k], np.uint8); im = im if im.shape[2] == 4 else np.ascontiguousarray(np.dstack([im, np.full(im.shape[:2], 255, np.uint8)])); keep.append(im)
                setattr(m, a, im.ctypes.data); setattr(m, b[0], im.shape[1]); setattr(m, b[1], im.shape[0])
        mats.append(m)
    f32 = lambda a: np.ascontiguousarray(np.concatenate(a), np.float32)
    V, N, T, U = f32(Vs), f32(Ns), f32(Ts), f32(Us); I = np.ascontiguousarray(np.concatenate(Is), np.int32); M = np.ascontiguousarray(np.concatenate(Ms), np.int32)
    ma = (Mat * len(mats))(*mats); W, H = w * ss, h * ss; VP = look(eye, at, fov, w / h).astype(np.float32)
    s = np.array(sun, float); s /= np.linalg.norm(s); body = V[:-4] if ground else V; c = (body.min(0) + body.max(0)) / 2; r = np.linalg.norm(body.max(0) - body.min(0)) / 2 + .02
    a = np.cross(s, [0, 1, 0.01]); a /= np.linalg.norm(a); b = np.cross(a, s); S = np.eye(4); S[0, :3], S[1, :3], S[2, :3] = a / r, b / r, -s / r; S[:3, 3] = -S[:3, :3] @ c
    out = np.zeros((H, W, 3), np.uint8); zb = np.zeros((H, W), np.float32); bg = np.array([.33, .45, .62, .75, .78, .8], np.float32); sf = s.astype(np.float32); ef = np.array(eye, np.float32); Sf = np.ascontiguousarray(S, np.float32); VPf = np.ascontiguousarray(VP)
    L.render(W, H, ptr(VPf), ptr(ef), len(V), ptr(V), ptr(N), ptr(T), ptr(U), len(I), ptr(I), ptr(M), ctypes.cast(ma, P), ptr(sf), sunI, amb, sm, ptr(Sf), ptr(out), ptr(zb), ptr(bg))
    im = Image.fromarray(out).resize((w, h), Image.BOX)
    if path: im.save(path)
    return im

def sheet(ims, cols, path):
    w, h = ims[0].size; n = len(ims); s = Image.new('RGB', (w * cols, h * ((n + cols - 1) // cols)))
    for i, m in enumerate(ims): s.paste(m, (i % cols * w, i // cols * h))
    s.save(path); return s

def tri(f):
    f = np.asarray(f); a = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); return a[(a[:, 0] != a[:, 1]) & (a[:, 1] != a[:, 2]) & (a[:, 0] != a[:, 2])]
