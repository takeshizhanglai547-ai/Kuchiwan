"""造形レーン共通: パス、乱数、タイル可能ノイズ"""
import os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SCR = os.environ.get('BASOU_SCRATCH', '/tmp/claude-0/s/591176821164/scratchpad/A')
OUT = os.path.join(SCR, 'out'); os.makedirs(OUT, exist_ok=True)
FONTS = os.environ.get('BASOU_FONTS', os.path.join(SCR, 'fonts'))   # npm pack @fontsource/* を展開した場所(OFL)

def noise(h, w, fx, fy, seed, beta=1.6, octave_cut=0.0):
    """tileable fractal noise 0..1. fx,fy = 周期内のおおよその特徴数"""
    r = np.random.default_rng(seed); s = np.fft.rfft2(r.standard_normal((h, w)))
    ky = np.fft.fftfreq(h) * h; kx = np.fft.rfftfreq(w) * w
    k = np.sqrt((kx[None] / max(fx, .01)) ** 2 + (ky[:, None] / max(fy, .01)) ** 2)
    a = 1 / (1 + k ** beta * 1.0); a[0, 0] = 0
    if octave_cut: a *= k < octave_cut
    n = np.fft.irfft2(s * a, (h, w)); n -= n.mean(); n /= n.std() + 1e-9
    return np.clip(n * .2 + .5, 0, 1)

def white(h, w, seed): return np.random.default_rng(seed).random((h, w))
def smooth(a, b, x): t = np.clip((x - a) / (b - a + 1e-12), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    a = np.asarray(a, float); b = np.asarray(b, float); t = np.asarray(t, float)
    if t.ndim == 2: t = t[..., None]
    return a * (1 - t) + b * t
def col(r, g, b): return np.array([r, g, b], float) / 255
def mul(img, m): return img * (m[..., None] if np.ndim(m) == 2 else m)
