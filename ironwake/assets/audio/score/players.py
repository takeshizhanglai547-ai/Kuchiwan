"""PIER SEVEN - recorded orchestral players: VSCO-2 Community Edition (Versilian Studios, CC0 1.0).

The soundfonts give every section its body; these recordings of real horns, trombones, tuba, trumpet, violins, violas,
cellos, basses, timpani, bass drum, harp and piano go on top and carry the exposed lines (no General-MIDI solo anywhere).
Sources (fetched once with `npm pack` into $IRONWAKE_VSCO, default ~/.cache/ironwake-vsco): the npm packages
@minicut/music-samples-1/-2 (original WAVs) and tiny-orchestra (trumpet, violas, basses, harp as edited MP3s)."""
import glob
import json
import os
import re
import subprocess
import numpy as np
from numba import njit
from scipy import signal
import soundfile as sf
from dsp import SR, F, db

CACHE = os.environ.get('IRONWAKE_VSCO', os.path.join(os.path.expanduser('~'), '.cache', 'ironwake-vsco'))
W = 'VSCO-2-CE'
# name: (source, glob, sustained)
INST = {'horn': ('w', 'Brass/F Horn/sus', 1), 'bone': ('w', 'Brass/Tenor Trombone/sus', 1), 'tuba': ('w', 'Brass/Tuba/sus', 1), 'violins': ('w', 'Strings/Violin Section/susVib', 1),
        'celli': ('w', 'Strings/Cello Section/susvib', 1), 'spic': ('w', 'Strings/Cello Section/spic', 0), 'timp': ('t', 'timpani', 0), 'piano': ('w', 'Keys/Upright Piano', 0),
        'bdrum': ('w', 'VSCO 1 Percussion/drums/bass', 0), 'trumpet': ('t', 'trumpet', 1), 'violas': ('t', 'violas', 1), 'basses': ('t', 'basses', 1), 'harp': ('t', 'harp', 0), 'bassoon': ('t', 'bassoon', 1)}
_I = {}


def npm(pkg):
    d = os.path.join(CACHE, re.sub(r'[/@]', '_', pkg))
    if not os.path.isdir(d):
        os.makedirs(d); f = subprocess.check_output(['npm', 'pack', '--ignore-scripts', '--silent', pkg], cwd=d, text=True).split()[-1]
        subprocess.check_call(['tar', 'xzf', f], cwd=d); os.remove(os.path.join(d, f))
    return os.path.join(d, 'package')


def _read(p):
    if p.endswith('.mp3'):
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
        return np.frombuffer(b, 'f4').reshape(-1, 2).T.astype(F)
    x, r = sf.read(p, dtype='float32', always_2d=True)
    return signal.resample_poly(x[:, :2].T, 160, 147, axis=-1).astype(F) if r == 44100 else x[:, :2].T


def _tune(x, m, sus):
    """Cents by which the recording differs from the MIDI pitch m (harmonic comb over +-70 cents)."""
    y = x.mean(0)[int((.35 if sus else .04) * SR):][:int(1.3 * SR)]; y = y * np.hanning(len(y)); n = 1 << 18; A = np.abs(np.fft.rfft(y, n)); f0 = 440 * 2 ** ((m - 69) / 12)
    c = np.arange(-70, 71); hs = [h for h in range(1, 9) if f0 * h < 5000]
    s = sum(A[np.round(f0 * h * 2 ** (c / 1200) * n / SR).astype(int)] / (A[int(f0 * h * .95 * n / SR):int(f0 * h * 1.05 * n / SR) + 1].max() + 1e-9) * A[int(f0 * h * .95 * n / SR):int(f0 * h * 1.05 * n / SR) + 1].max() ** .5 for h in hs)
    return float(c[np.argmax(np.convolve(s, np.hanning(9), 'same'))])


def load(name):
    if name in _I: return _I[name]
    src, g, sus = INST[name]; out = []
    if src == 't':
        root = npm('tiny-orchestra') + '/samples'; M = json.load(open(root + '/manifest.json'))['instruments'][g]['samples']
        files = [(f"{root}/{s['file']}", s['midi'], 1 if s['vel'] < .8 else 2) for s in M]
    else:
        files = []
        for k in (1, 2):
            for p in sorted(glob.glob(f'{npm(f"@minicut/music-samples-{k}")}/{W}/{g}/*.wav')):
                b = os.path.basename(p); m = re.search(r'_([A-G]#?)(\d)_', b); v = re.search(r'_v(\d)', b)
                if name == 'bdrum': files.append((p, 43, {'mp': 1, 'ff': 2, 'fff': 3}[b.split('_')[1]])); continue
                if name == 'piano': files.append((p, 21 + 2 * int(b[-7:-4]), 1)); continue
                files.append((p, 12 * (int(m[2]) + 2) + 'C C# D D# E F F# G G# A A# B'.split().index(m[1]), int(v[1]) if v else 1))
    for p, m, v in files:
        x = _read(p); e = np.abs(x).max(0); i = max(0, int(np.argmax(e > e.max() * .06)) - int(.006 * SR)); x = x[:, i:].copy()
        x[:, :96] *= np.linspace(0, 1, 96)
        if sus:      # drop the release: keep what stays within 14 dB of the body
            q = np.cumsum(np.concatenate([np.zeros(2400), x.mean(0) ** 2, np.zeros(2400)])); r = np.sqrt((q[4799:] - q[:-4799]) / 4800 + 1e-12); b = np.median(r[int(.3 * SR):int(1.5 * SR)]); k = np.nonzero(r > b * .2)[0]; x = x[:, :max(int(1.2 * SR), k[-1] - 4000)]
        y = x[:, int(.25 * SR):int(1.8 * SR)] if sus else x[:, :int(.25 * SR)]
        x = x / (np.sqrt(np.mean(y ** 2)) + 1e-9) * .1
        c = 0.0 if name == 'bdrum' else _tune(x, m, sus)
        out.append((m + c / 100, m, v, x.astype(F)))
    _I[name] = out; return out


@njit(cache=True, fastmath=True)
def _add(out, wrap, i0, s, ratio, p0, la, lb, xf, nn, att, rel, gl, gr, env, blk, off):
    N = out.shape[1]; L = s.shape[1]; p = p0; D = lb - la; zl = 0.0; zr = 0.0; a = 1.0; amp = 0.0
    for j in range(nn + rel):
        k = i0 + j
        if (j & 31) == 0:
            q = (k + off) // blk
            if q < 0: q = 0
            if q >= env.shape[0]: q = env.shape[0] - 1
            e = env[q]; amp = e ** 1.25; fc = 1500.0 * 2.0 ** (3.6 * e)
            a = 1.0 - np.exp(-6.2832 * fc / 48000.0) if fc < 16000 else 1.0
        i = int(p)
        if i + 2 >= L: break
        t = p - i; h = i - 1 if i > 0 else 0
        w = 0.0
        if D > 0 and p > lb - xf: w = (p - (lb - xf)) / xf
        g = amp
        if j < att: g *= 0.5 - 0.5 * np.cos(np.pi * j / att)
        if j > nn: u = 1.0 - (j - nn) / rel; g *= u * u
        for c in range(2):
            y0 = s[c, h]; y1 = s[c, i]; y2 = s[c, i + 1]; y3 = s[c, i + 2]
            y = y1 + 0.5 * t * (y2 - y0 + t * (2 * y0 - 5 * y1 + 4 * y2 - y3 + t * (3 * (y1 - y2) + y3 - y0)))
            if w > 0:
                r = p - D; ii = int(r); tt = r - ii
                y = y * np.sqrt(1 - w) + (s[c, ii] * (1 - tt) + s[c, ii + 1] * tt) * np.sqrt(w)
            if c == 0: zl += a * (y - zl); y = zl * gl
            else: zr += a * (y - zr); y = zr * gr
            if wrap: out[c, k % N] += y * g
            elif 0 <= k < N: out[c, k] += y * g
        p += ratio
        if D > 0 and p >= lb: p -= D


def render(notes, name, spb, N, loop=True, cc=None, seed=1, human=.007, gate=.95, legato=0.0, tr=0, cents=0.0, delay=0.0, pan=0.0, gain=1.0, shift=0, rel=.16, width=1.0):
    """One line by recorded players. cc: f(beats) -> 0..1 expression (level and brightness). shift: take the neighbouring
    recordings (a second desk). Connected notes are slurred: the bow / tongue attack is skipped and the notes overlap."""
    S = load(name); sus = INST[name][2]; rg = np.random.default_rng(seed); out = np.zeros((2, N), F); B = N / SR / spb
    nb = 2048; env = np.ones(nb) if cc is None else np.clip(cc((np.arange(nb) + .5) / nb * B), .02, 1); blk = int(np.ceil(N / nb))
    nl = max(s[2] for s in S); last = {}; nt = sorted(notes); ends = {round(b + d, 3): p for b, d, p, v in nt}
    for i, (b, d, p, v) in enumerate(nt):
        q = p + tr; lay = 1 + min(nl - 1, int(v * nl * 1.02)); c = sorted(S, key=lambda s: (abs(s[1] - q) + 2.5 * abs(s[2] - lay), s[1]))
        c = [s for s in c if s[2] == c[0][2] and abs(s[1] - c[0][1]) <= 5 or s is c[0]]; near = [s for s in c if s[1] == c[0][1]]
        s = near[(last.get(q, -1) + 1) % len(near)] if not shift or len(c) < 2 else c[min(len(c) - 1, shift)]; last[q] = last.get(q, -1) + 1
        x = s[3]; r = 2.0 ** ((q - s[0] + (cents + rg.normal(0, 3)) / 100) / 12)
        slur = sus and legato > 0 and any(abs(b - e) < .02 for e in (round(b, 3),) if e in ends) and ends[round(b, 3)] != p
        t = b * spb + delay + rg.normal(0, human); n = max(int(.05 * SR), int((d * spb * gate + legato) * SR))
        if not loop: t = max(0.0, t)
        if sus: L = x.shape[1]; la, lb = .42 * L, L - 64.; xf = min(.3 * SR, .4 * (lb - la)); rl = int(rel * SR)
        else: la = lb = xf = 0.; n = max(n, int(.16 * SR)); rl = int(max(rel, .25) * SR)
        g = gain * (.25 + .75 * v) ** 1.6 * (1 + rg.normal(0, .04))
        p0 = .075 * SR if slur else 0.0; j = int(t * SR); e = env if not loop else np.roll(env, 0)
        _add(out, loop, j, x, r, p0, la, lb, xf, n, int((.055 if slur else .002) * SR), rl, g * min(1, 1 - pan), g * min(1, 1 + pan), e, blk, 0)
    if width != 1: m = out.mean(0); out = np.stack([m + (out[0] - m) * width, m + (out[1] - m) * width]).astype(F)
    return out
