"""assets/audio/sfx/sdk.py - offline sound-design toolkit for IRONWAKE (owner: audio designer).

Everything is generated: no recorded or third-party audio. 48 kHz float64 mono arrays; stereo is
(n, 2). Each recipe gets an R (seeded numpy generator), so a build is reproducible bit for bit.

  noise / turb        coloured noise; turb = turbulence (log-normal intermittency, shock-skewed)
  spec                time-varying spectral shaping of a noise body (curve(f, t) in dB)
  nwave / thump       Friedlander blast wave; pitch-dropping saturated sub
  modal, plate_modes, beam_modes, strike     struck-metal synthesis (mode doublets, freq-dependent decay)
  grains              debris / gravel / spark granular tails
  arc                 electric discharge (chaotic mains-rate re-strikes)
  ir_*, conv          image-source flavoured outdoor canyon / yard / hull responses
  sat, squash, transient, limit, doppler, eq      processing
"""
import numpy as np
from numba import njit
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly, fftconvolve

SR = 48000
TAU = 2 * np.pi


class R:
    """Seeded random source with audio helpers."""
    def __init__(self, seed):
        self.g = np.random.default_rng(seed)

    def u(self, a=0.0, b=1.0):
        return float(self.g.uniform(a, b))

    def cents(self, c):
        return 2 ** (self.g.uniform(-c, c) / 1200)

    def n(self, n):
        return self.g.standard_normal(int(n))

    def pick(self, xs):
        return xs[int(self.g.integers(len(xs)))]

    def sign(self):
        return 1 if self.g.random() < 0.5 else -1


# ------------------------------------------------------------------ basics
def N(sec):
    return max(1, int(round(sec * SR)))


def tt(sec):
    return np.arange(N(sec)) / SR


def db(x):
    return 10 ** (x / 20)


def buf(sec, ch=1):
    return np.zeros(N(sec)) if ch == 1 else np.zeros((N(sec), ch))


def add(dst, src, t=0.0, g=1.0):
    """Mix src into dst at t seconds (cropped); mono into stereo is centred."""
    i = int(round(t * SR))
    if i < 0:
        src = src[-i:]
        i = 0
    n = min(len(src), len(dst) - i)
    if n <= 0:
        return dst
    s = src[:n]
    if dst.ndim == 2 and s.ndim == 1:
        s = s[:, None]
    dst[i:i + n] += s * g
    return dst


def pan(x, p):
    """Equal-power pan, p -1..1."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2) * 0.9


def norm(x, peak=1.0):
    return x * (peak / (np.max(np.abs(x)) + 1e-12))


def rmsn(x, level=0.2):
    return x * (level / (np.sqrt(np.mean(x * x)) + 1e-12))


# ------------------------------------------------------------------ envelopes
def exp_env(sec, tau, att=0.0005, hold=0.0):
    t = tt(sec)
    e = np.where(t < att, t / max(att, 1e-9), 1.0)
    e = np.where(t < att, 0.5 - 0.5 * np.cos(np.pi * e), e)
    return e * np.exp(-np.maximum(0, t - att - hold) / tau) * release(len(t))


def release(n, part=0.25):
    """Cosine release over the last part of a layer, so no layer ever ends on a step."""
    w = np.ones(n)
    m = max(2, int(n * part))
    w[-m:] = 0.5 + 0.5 * np.cos(np.pi * np.arange(1, m + 1) / m)
    return w


def pts(sec, *p, curve='lin'):
    """Breakpoint envelope: pts(1.0, (0, 0), (0.1, 1), (1, 0)). curve 'exp' = geometric interpolation."""
    t = tt(sec)
    xs = [a for a, _ in p]
    ys = np.array([b for _, b in p], float)
    if curve == 'exp':
        return np.exp(np.interp(t, xs, np.log(np.maximum(ys, 1e-5))))
    return np.interp(t, xs, ys)


def fade(x, a=0.0005, b=0.01):
    x = x.copy()
    na, nb = min(N(a), len(x)), min(N(b), len(x))
    wa = 0.5 - 0.5 * np.cos(np.pi * np.arange(na) / na)
    wb = 0.5 + 0.5 * np.cos(np.pi * (np.arange(nb) + 1) / nb)
    if x.ndim == 2:
        wa, wb = wa[:, None], wb[:, None]
    x[:na] *= wa
    x[-nb:] *= wb
    return x


# ------------------------------------------------------------------ filters
def _sos(kind, f, o):
    f = np.clip(f, 5, SR * 0.49)
    return butter(o, f, kind, fs=SR, output='sos')


def lp(x, f, o=2):
    return sosfilt(_sos('lowpass', f, o), x, axis=0)


def hp(x, f, o=2):
    return sosfilt(_sos('highpass', f, o), x, axis=0)


def bp(x, a, b, o=2):
    return sosfilt(_sos('bandpass', [a, b], o), x, axis=0)


def eq(x, *bands):
    """Zero-phase FFT equaliser: bands (freq, gain dB, width in octaves); ('lo'|'hi', f, dB) shelves."""
    n = len(x)
    m = 1 << int(np.ceil(np.log2(n + 4096)))
    f = np.fft.rfftfreq(m, 1 / SR)
    lf = np.log2(np.maximum(f, 5))
    g = np.zeros_like(f)
    for b in bands:
        if b[0] == 'lo':
            g += b[2] / (1 + np.exp((lf - np.log2(b[1])) * 4))
        elif b[0] == 'hi':
            g += b[2] / (1 + np.exp(-(lf - np.log2(b[1])) * 4))
        else:
            g += b[1] * np.exp(-0.5 * ((lf - np.log2(b[0])) / (b[2] / 2)) ** 2)
    G = 10 ** (g / 20)
    if x.ndim == 2:
        G = G[:, None]
    # minimum-phase version, so transients never get a pre-echo
    c = np.fft.irfft(np.log(np.maximum(10 ** (g / 20), 1e-6)), m)
    w = np.zeros(m)
    w[0] = 1
    w[1:m // 2] = 2
    w[m // 2] = 1
    H = np.exp(np.fft.rfft(c * w))
    if x.ndim == 2:
        H = H[:, None]
    return np.fft.irfft(np.fft.rfft(x, m, axis=0) * H, m, axis=0)[:n]


@njit(cache=True)
def _svf(x, fc, q, mode, sr):
    n = len(x)
    y = np.empty(n)
    s1 = 0.0
    s2 = 0.0
    for i in range(n):
        g = np.tan(np.pi * min(max(fc[i], 8.0), sr * 0.45) / sr)
        k = 1.0 / q[i]
        a1 = 1.0 / (1.0 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
        v3 = x[i] - s2
        v1 = a1 * s1 + a2 * v3
        v2 = s2 + a2 * s1 + a3 * v3
        s1 = 2 * v1 - s1
        s2 = 2 * v2 - s2
        if mode == 0:
            y[i] = v2
        elif mode == 1:
            y[i] = k * v1
        else:
            y[i] = x[i] - k * v1 - v2
    return y


def svf(x, fc, q=0.7, mode='lp'):
    """Time-varying state-variable filter; fc / q scalars or per-sample arrays."""
    n = len(x)
    fc = np.broadcast_to(np.asarray(fc, float), n) if np.ndim(fc) == 0 else np.asarray(fc, float)[:n]
    q = np.broadcast_to(np.asarray(q, float), n) if np.ndim(q) == 0 else np.asarray(q, float)[:n]
    return _svf(np.ascontiguousarray(x, float), np.ascontiguousarray(fc), np.ascontiguousarray(q), {'lp': 0, 'bp': 1, 'hp': 2}[mode], SR)


# ------------------------------------------------------------------ noise
def noise(r, sec, slope=0.0):
    """Gaussian noise with a spectral slope in dB/octave (0 white, -3 pink, -6 brown); unit RMS."""
    n = N(sec)
    m = max(n, 4096)
    X = np.fft.rfft(r.n(m))
    f = np.fft.rfftfreq(m, 1 / SR)
    X *= (np.maximum(f, 18) / 1000) ** (slope / 6.0206)
    X[f < 15] = 0
    x = np.fft.irfft(X, m)[:n]
    return x / (np.std(x) + 1e-12)


def smooth(r, sec, rate):
    """Unit-variance random control signal, band-limited to `rate` Hz."""
    n = N(sec)
    k = int(np.ceil(sec * rate)) + 4
    p = r.n(k)
    x = np.arange(n) / SR * rate + 1
    i = x.astype(int)
    f = x - i
    a, b, c, d = p[i - 1], p[i], p[np.minimum(i + 1, k - 1)], p[np.minimum(i + 2, k - 1)]
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


def turb(r, sec, slope=-4, depth=0.5, rate=30, skew=0.0):
    """Turbulent flow: noise with multi-scale log-normal intermittency. skew > 0 steepens the
    positive pressure peaks (rocket / blast 'crackle')."""
    x = noise(r, sec, slope)
    m = 0
    for k, a in ((1, 1.0), (3.1, 0.7), (9.7, 0.45)):
        m = m + a * smooth(r, sec, rate * k)
    x = x * np.minimum(np.exp(depth * m - depth * depth), 3.2)
    if skew:
        s = np.std(x) + 1e-9
        y = x / s
        y = np.where(y > 0, y + skew * y * y, y / (1 + skew * -y))
        y = np.concatenate([[0], np.diff(y)]) * 1.2 + y * 0.6     # shock fronts
        x = (y - y.mean()) * s
    x = x / (np.std(x) + 1e-12)
    x = 3.4 * np.tanh(x / 3.4)                           # rare spikes would sound like dropouts, not turbulence
    return x / (np.std(x) + 1e-12)


def spec(x, curve, win=1024):
    """STFT shaping: curve(f, t) -> dB gain array for frame time t (s). win short = tight transients."""
    hop = win // 4
    w = np.sqrt(np.hanning(win + 1)[:win])
    n = len(x)
    y = np.zeros(n + 2 * win)
    p = np.concatenate([np.zeros(win), x, np.zeros(win)])
    f = np.maximum(np.fft.rfftfreq(win, 1 / SR), 10)
    for i in range(0, len(p) - win, hop):
        X = np.fft.rfft(p[i:i + win] * w)
        X *= 10 ** (np.maximum(curve(f, max(0, (i - win / 2) / SR)), -120) / 20)
        y[i:i + win] += np.fft.irfft(X, win) * w
    return y[win:win + n] / 2


def band(f, lo, hi, slo=12, shi=12):
    """dB curve: flat lo..hi, slo / shi dB per octave outside."""
    return -slo * np.maximum(0, np.log2(lo / f)) - shi * np.maximum(0, np.log2(f / hi))


# ------------------------------------------------------------------ blast + sub
def nwave(ms, b=1.0, sec=None, rise=0.00002):
    """Friedlander overpressure: instant rise, exponential fall through a negative phase."""
    T = ms / 1000
    t = tt(sec or T * 7)
    p = (1 - t / T) * np.exp(-b * t / T)
    k = max(1, N(rise))
    p[:k] *= np.linspace(0, 1, k + 1)[1:]
    return p


def thump(sec, f0, f1, drop=0.05, tau=0.15, att=0.002, drive=1.5, phase=0.0):
    """Sub impact: sine falling f0 -> f1 (time constant `drop`), saturated so it survives small speakers."""
    t = tt(sec)
    f = f1 + (f0 - f1) * np.exp(-t / drop)
    w = R(int(f0 * 100 + f1 * 7919 + sec * 31))           # turbulence on the phase: a pressure slam, not a synth tom
    ph = TAU * np.cumsum(f) / SR + phase + (0.45 * smooth(w, sec, 70) + 0.5 * smooth(w, sec, 24)) * np.minimum(1, t / 0.02)
    x = np.sin(ph) * exp_env(sec, tau, att) * (1 + 0.12 * smooth(w, sec, 45))
    return np.tanh(x * drive) / np.tanh(drive)


# ------------------------------------------------------------------ metal
def plate_modes(r, f0, n=60, aspect=1.45, spread=0.03, fmax=14000):
    """Clamped plate: f ~ (m^2 + (n a/b)^2), perturbed (ribs, bolts, welds)."""
    fs = []
    for a in range(1, 26):
        for b in range(1, 26):
            fs.append((a * a + (b * aspect) ** 2) / (1 + aspect ** 2))
    fs = np.sort(np.array(fs))
    # fill logarithmically, so the top octaves are represented without thousands of modes
    fs = fs[fs * f0 < fmax]
    if len(fs) > n:
        idx = np.unique(np.round(np.geomspace(1, len(fs), n)).astype(int) - 1)
        fs = fs[idx]
    return fs * f0 * np.exp(r.n(len(fs)) * spread)


def beam_modes(r, f0, n=14, spread=0.012, fmax=14000):
    """Free-free girder / rail / blade: (2k+1)^2 series plus torsional modes."""
    k = np.arange(1, n + 1)
    fs = np.concatenate([((2 * k + 1) / 3.0112) ** 2 * f0, f0 * 2.31 * k * 1.07])
    fs = np.sort(fs[fs < fmax])
    return fs * np.exp(r.n(len(fs)) * spread)


@njit(cache=True)
def _bank(exc, f, a, d, n, sr):
    y = np.zeros(n)
    m = len(exc)
    for k in range(len(f)):
        w = 2 * np.pi * f[k] / sr
        rr = np.exp(-1.0 / (d[k] * sr))
        c = 2 * rr * np.cos(w)
        r2 = -rr * rr
        g = a[k] * np.sin(w)
        y1 = 0.0
        y2 = 0.0
        for i in range(n):
            e = exc[i] if i < m else 0.0
            v = g * e + c * y1 + r2 * y2
            y2 = y1
            y1 = v
            y[i] += v
            if i > m and abs(v) < 1e-9 and abs(y2) < 1e-9:
                break
    return y


def modal(r, sec, freqs, exc, t60=0.6, fdamp=2500.0, tilt=-3.0, hit=None, split=0.0025, dmin=0.004):
    """Excite a mode bank with `exc`. t60 = decay of the lowest modes; modes above fdamp die
    progressively faster (steel); tilt dB/oct amplitude slope; split = doublet detune (beating)."""
    f = np.asarray(freqs, float)
    f = f[(f > 20) & (f < SR * 0.42)]
    pos = np.abs(np.sin(np.pi * np.arange(1, len(f) + 1) * (hit if hit is not None else r.u(0.17, 0.43)))) + 0.12
    a = 10 ** (tilt * np.log2(f / f[0]) / 20) * pos * np.exp(r.n(len(f)) * 0.35)
    d = (t60 / 6.91) / (1 + (f / fdamp) ** 1.4) * np.exp(r.n(len(f)) * 0.25)
    d = np.maximum(d, dmin)
    if split:
        f = np.concatenate([f, f * (1 + split * (0.4 + np.abs(r.n(len(f)))))])
        a = np.concatenate([a, a * 0.6])
        d = np.concatenate([d, d * 0.85])
    return _bank(np.ascontiguousarray(exc, float), f, a, d, N(sec), SR) * release(N(sec), 0.15)


def contact(r, ms=0.4, grit=0.3, chatter=0):
    """Contact force: half-sine Hertz pulse + micro-bounce grit; chatter = extra rattling hits."""
    n = max(3, N(ms / 1000))
    p = np.sin(np.pi * np.arange(n) / n) ** 1.5 / n * 40
    x = np.zeros(N(ms / 1000 * 10 + 0.02 * chatter + 0.002))
    x[:n] += p
    g = r.n(len(x)) * np.exp(-np.arange(len(x)) / (n * 2.2)) * grit / n * 14
    x += g
    t = ms / 1000 * 1.6
    for k in range(chatter):
        t += r.u(0.004, 0.018)
        i = N(t)
        m = min(n, len(x) - i)
        if m > 0:
            x[i:i + m] += p[:m] * r.u(0.15, 0.5) * 0.8 ** k
    return x


def strike(r, sec, kind='plate', f0=180, n=60, t60=0.5, ms=0.4, grit=0.4, chatter=0, fdamp=2500, tilt=-3, aspect=1.45, spread=0.03):
    """One struck piece of steel, peak 1."""
    m = plate_modes(r, f0, n, aspect, spread) if kind == 'plate' else beam_modes(r, f0, n)
    return norm(modal(r, sec, m, contact(r, ms, grit, chatter), t60, fdamp, tilt))


# ------------------------------------------------------------------ granular
def grains(r, sec, n, t0, t1, make, shape=1.6, g=(0.2, 1.0), fall=0.7, ch=1, width=0.8):
    """Scatter n grains made by make(r, u) over t0..t1; density front-loaded by `shape`; later = quieter."""
    out = buf(sec, ch)
    for _ in range(n):
        u = r.u() ** shape
        s = make(r, u)
        lv = r.u(*g) * (1 - fall * u)
        add(out, s if ch == 1 else pan(s, r.u(-width, width)), t0 + (t1 - t0) * u, lv)
    return out


def chip(r, u=0, f=(900, 5200), tau=(0.002, 0.012)):
    """Stone / concrete chip: filtered click, no ring."""
    f0 = r.u(*f) * (1 - 0.4 * u)
    s = tau[0] + (tau[1] - tau[0]) * r.u()
    x = r.n(N(s * 6)) * np.exp(-tt(s * 6)[:N(s * 6)] / s)
    return norm(bp(x, f0 * 0.6, min(20000, f0 * 1.7), 1))


def lump(r, u=0):
    """Concrete lump landing: dull thud + chip."""
    x = thump(0.14, r.u(150, 260), r.u(60, 95), 0.012, 0.028, 0.001, 1.6) * 0.8
    add(x, chip(r, u, (500, 1800), (0.004, 0.016)), 0, 0.6)
    return x


def scrap(r, u=0, f=(160, 1500), t60=(0.08, 0.5), ms=(0.15, 0.7)):
    """Torn steel fragment landing (with a bounce)."""
    f0 = np.exp(r.u(np.log(f[0]), np.log(f[1])))
    T = r.u(*t60) * (1 - 0.4 * u)
    return strike(r, T * 1.5 + 0.03, r.pick(['plate', 'beam']), f0, 26, T, r.u(*ms), 0.6, int(r.u(0, 3.9)), 3000, -2)


def crackle(r, sec, rate, tau=0.0008, f=(1500, 9000), heavy=2.2):
    """Poisson micro-discharges / embers; rate = events per second (scalar or per-sample array)."""
    n = N(sec)
    lam = np.broadcast_to(np.asarray(rate, float), n) / SR
    hit = r.g.random(n) < lam
    x = np.zeros(n)
    k = np.flatnonzero(hit)
    x[k] = (r.g.pareto(heavy, len(k)) + 0.2) * np.where(r.g.random(len(k)) < 0.5, -1, 1)
    x = np.clip(x, -6, 6)
    m = N(tau * 7)
    ker = r.n(m) * np.exp(-np.arange(m) / SR / tau)
    x = fftconvolve(x, ker)[:n]
    return bp(x, f[0], f[1], 1)


def arc(r, sec, rate=110, jit=0.25, f=(700, 9500), body=(420, 1130, 2260), hum=0.4, soft=0.0):
    """Electric arc: re-strikes near `rate` Hz (scalar or array), each a shock + ringing plasma column
    + broadband spit. Reads as tearing electricity, not a synth buzz."""
    n = N(sec)
    rate = np.broadcast_to(np.asarray(rate, float), n)
    x = np.zeros(n)
    amp = np.exp(0.8 * smooth(r, sec, 45))
    t = 0.0
    i = 0
    s = 1
    while i < n:
        x[i] += s * amp[i] * r.u(0.4, 1.2)
        if r.u() < 0.35:
            j = min(n - 1, i + int(r.u(0.0004, 0.003) * SR))
            x[j] -= s * amp[i] * r.u(0.2, 0.9)
        s = -s if r.u() < 0.8 else s
        t += max(0.0006, (1 / rate[i]) * (1 + jit * r.n(1)[0]))
        i = int(t * SR)
    m = N(0.006)
    te = np.arange(m) / SR
    ker = r.n(m) * np.exp(-te / 0.0011) + 0.9 * np.exp(-te / 0.0003)
    y = bp(fftconvolve(x, ker)[:n], f[0], f[1], 1)
    res = 0
    for k, b in enumerate(body):
        res = res + svf(y, b * (1 + 0.05 * smooth(r, sec, 22)), 6, 'bp') * (1.2 / (k + 1))
    spit = noise(r, sec, 1) * np.exp(0.9 * smooth(r, sec, 90)) * amp
    spit = hp(spit, 2500) * 0.08 * (0.35 + 0.65 * np.clip(lp(np.abs(fftconvolve(x, np.exp(-te / 0.002))[:n]), 400), 0, 2))
    low = lp(fftconvolve(x, np.exp(-np.arange(N(0.02)) / SR / 0.004))[:n], 320) * hum
    return y * 1.0 + res * 0.9 + spit + hp(low, 60) * (1 - soft)


# ------------------------------------------------------------------ tonal balance
EDGES = (18, 70, 250, 900, 3000, 7000, 20000)


def band_db(x):
    m = x if x.ndim == 1 else x.mean(1)
    X = np.abs(np.fft.rfft(m, max(len(m), 8192))) ** 2
    f = np.fft.rfftfreq(max(len(m), 8192), 1 / SR)
    e = np.array([np.sum(X[(f >= a) & (f < b)]) for a, b in zip(EDGES[:-1], EDGES[1:])])
    return 10 * np.log10(e / np.sum(e) + 1e-9)


def balance(x, share, lim=13.0):
    """Mastering EQ: pull the six band energies towards `share` (%), minimum phase, +-lim dB."""
    want = 10 * np.log10(np.asarray(share, float) / np.sum(share) + 1e-6)
    ctr = np.log2(np.sqrt(np.array(EDGES[:-1]) * np.array(EDGES[1:])))
    n = len(x)
    m = 1 << int(np.ceil(np.log2(n + 16384)))
    lf = np.log2(np.maximum(np.fft.rfftfreq(m, 1 / SR), 5))
    g, y = np.zeros(6), x
    X = np.fft.rfft(x, m, axis=0)
    for _ in range(6):
        g = np.clip(g + 0.8 * (want - band_db(y)), -lim, lim)
        c = np.fft.irfft(np.interp(lf, ctr, g) * np.log(10) / 20, m)
        c[1:m // 2] *= 2
        c[m // 2 + 1:] = 0
        H = np.exp(np.fft.rfft(c))
        y = np.fft.irfft(X * (H if x.ndim == 1 else H[:, None]), m, axis=0)[:n]
        g -= np.max(g) if np.min(g) > 0 else 0
    return y


# ------------------------------------------------------------------ rooms
def _tail(r, sec, bands, build):
    """Multi-band exponential late field; bands = [(lo, hi, rt60, gain)]."""
    t = tt(sec)
    y = 0
    for lo, hi, rt, g in bands:
        b = r.n(len(t))
        b = bp(b, max(20, lo), min(hi, 21000), 2)
        y = y + b / (np.std(b) + 1e-12) * g * np.exp(-6.91 * t / rt)
    return y * (1 - np.exp(-t / build)) ** 2


def ir_canyon(r, sec=3.6, ch=2, far=1.0, wet=1.0):
    """Outdoor industrial canyon (pier, containers, furnace wall): discrete facade reflections that
    lose highs with path length, a slow diffuse build and a dark roll-off. No direct sound."""
    out = np.zeros((N(sec), ch))
    faces = [(0.032, 0.55), (0.051, 0.4), (0.083, 0.42), (0.128, 0.5), (0.171, 0.36), (0.236, 0.42), (0.334, 0.34), (0.47, 0.26), (0.66, 0.2), (0.91, 0.13), (1.27, 0.08)]
    for d, g in faces:
        d = d * r.u(0.9, 1.12) * far
        p = r.u(-0.9, 0.9)
        m = N(0.006 + 0.05 * d)                      # a rough facade smears the echo
        x = r.n(m) * np.exp(-np.arange(m) / (m * 0.3))
        x[0] += 2.5
        x = lp(np.concatenate([x, np.zeros(N(0.02))]), max(700, 9000 / (1 + d * 14)), 1)
        x = x / np.sqrt(np.sum(x * x)) * g
        s = pan(x, p) if ch == 2 else x[:, None]
        if ch == 2:                                    # inter-aural offset
            k = int(p * 0.0006 * SR)
            s[:, 0 if k > 0 else 1] = np.roll(s[:, 0 if k > 0 else 1], abs(k))
        add(out, s, d)
    bands = [(28, 160, 3.2, 0.9), (160, 700, 2.4, 0.8), (700, 2500, 1.5, 0.42), (2500, 7000, 0.75, 0.2), (7000, 16000, 0.35, 0.09)]
    for c in range(ch):
        L = _tail(r, sec, bands, 0.09 * far)
        out[:, c] += L / np.sqrt(np.sum(L * L)) * 0.75
    out = fade(out, 0.0002, 0.25) * wet
    return out if ch == 2 else out[:, 0]


def ir_yard(r, sec=0.7, ch=1):
    """Close concrete / container yard: dense early field, short."""
    out = np.zeros((N(sec), ch))
    for c in range(ch):
        for _ in range(26):
            d = 0.004 + 0.09 * r.u() ** 1.4
            x = lp(np.concatenate([[1.0], np.zeros(200)]), r.u(2500, 9000), 1)
            add(out[:, c], x, d, r.sign() * 0.5 * np.exp(-d / 0.05) * r.u(0.4, 1))
        L = _tail(r, sec, [(60, 400, 0.8, 0.8), (400, 2500, 0.55, 0.7), (2500, 9000, 0.3, 0.35)], 0.012)
        out[:, c] += L / np.sqrt(np.sum(L * L)) * 0.7
    out = fade(out, 0.0001, 0.1)
    return out if ch == 2 else out[:, 0]


def ir_hull(r, sec=0.35, f0=120):
    """Inside of an armoured hull: short, boxy, metallic."""
    m = modal(r, sec, plate_modes(r, f0, 70, 1.3, 0.05, 6000), np.array([1.0]), 0.22, 1500, -1.5)
    L = _tail(r, sec, [(80, 500, 0.3, 1), (500, 3000, 0.2, 0.6)], 0.004)
    return fade(m / np.sqrt(np.sum(m * m)) * 0.7 + L / np.sqrt(np.sum(L * L)) * 0.5, 0.0001, 0.05)


def conv(x, ir, sec=None):
    """Wet signal only. mono x * stereo ir -> stereo."""
    n = N(sec) if sec else len(x)
    if ir.ndim == 2:
        return np.stack([fftconvolve(x if x.ndim == 1 else x[:, c], ir[:, c])[:n] for c in range(2)], 1)
    return fftconvolve(x, ir)[:n]


# ------------------------------------------------------------------ dynamics
def sat(x, drive=2.0, bias=0.0, os=4):
    """Oversampled tanh with optional even harmonics; unity small-signal is NOT kept (peak ~1)."""
    u = resample_poly(x, os, 1, axis=0)
    y = np.tanh(drive * u + bias) - np.tanh(bias)
    return resample_poly(y, 1, os, axis=0) / np.tanh(drive)


@njit(cache=True)
def _follow(x, ka, kr):
    y = np.empty(len(x))
    s = 0.0
    for i in range(len(x)):
        v = x[i]
        k = ka if v > s else kr
        s = k * s + (1 - k) * v
        y[i] = s
    return y


def follow(x, att, rel):
    a = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), 1)
    return _follow(np.ascontiguousarray(a), np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR)))


def _app(x, g):
    return x * (g if x.ndim == 1 else g[:, None])


def squash(x, thr=-18, ratio=3, att=0.004, rel=0.12, makeup=0.0):
    e = 20 * np.log10(follow(x, att, rel) + 1e-6)
    return _app(x, 10 ** ((-np.maximum(0, e - thr) * (1 - 1 / ratio) + makeup) / 20))


def transient(x, attack=4.0, sustain=0.0):
    """Transient shaper: attack / sustain boost in dB from the fast / slow envelope ratio."""
    f, s = follow(x, 0.0005, 0.03), follow(x, 0.015, 0.03)
    k = np.clip((20 * np.log10((f + 1e-5) / (s + 1e-5))) / 9, 0, 1)
    return _app(x, 10 ** ((k * attack + (1 - k) * sustain) / 20))


def limit(x, ceil_db=-1.0, look=0.0015, rel=0.06):
    c = db(ceil_db)
    a = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), 1)
    n = N(look)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    pk = maximum_filter1d(a, 2 * n + 1)
    g = np.minimum(1, c / np.maximum(pk, 1e-9))
    e = _follow(1 - g, 0.0, np.exp(-1 / (rel * SR)))
    g = uniform_filter1d(np.minimum(g, 1 - e), n)
    y = _app(x, g)
    return np.clip(y, -c, c)


def doppler(x, ratio):
    """Resample by a per-sample speed ratio (> 1 = approaching)."""
    p = np.cumsum(ratio) - ratio[0]
    return np.interp(p, np.arange(len(x)), x, right=0)


def body_db(x, win=0.05):
    """RMS (dBFS) of the loudest 50 ms."""
    p = x * x if x.ndim == 1 else np.mean(x * x, 1)
    w = min(N(win), len(p))
    c = np.concatenate([[0], np.cumsum(p)])
    return 10 * np.log10(np.max(c[w:] - c[:-w]) / w + 1e-12)


def dense(x, target):
    """Weight: drive the sound into an oversampled soft clipper until its loudest 50 ms sit at
    `target` dBFS under a 0 dBFS ceiling (the shock front flattens, the body comes up)."""
    x = norm(x)
    lo, hi = -6.0, 30.0
    for _ in range(9):
        g = (lo + hi) / 2
        y = x * db(g)
        y = y / (1 + np.abs(y) ** 2.5) ** 0.4
        if body_db(y) < target:
            lo = g
        else:
            hi = g
    u = resample_poly(x * db(g), 4, 1, axis=0)
    return norm(resample_poly(u / (1 + np.abs(u) ** 2.5) ** 0.4, 1, 4, axis=0))


# ------------------------------------------------------------------ finishing
def trim_tail(x, thr_db=-58, min_sec=0.03):
    a = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), 1)
    k = np.flatnonzero(a > np.max(a) * db(thr_db))
    end = max(N(min_sec), (k[-1] if len(k) else 0) + N(0.012))
    return x[:min(len(x), end)]


def finish(x, peak_db=-1.5, lo=22, tail=0.03, thr=-58, head=0.0003, tone=None, push=None):
    """DC / infrasonic cut, tonal balance, body density (dBFS of the loudest 50 ms), tail trim, fades, peak."""
    x = hp(x, lo, 2)
    if tone:
        x = dense(balance(x, tone), push - 2.5)
        x = balance(x, tone, 5)
    if push:
        x = hp(dense(x, push), lo * 0.8, 1)
    x = trim_tail(x, thr)
    x = fade(x, head, min(tail, len(x) / SR * 0.3))
    return norm(x, db(peak_db))


def make_loop(x, sec, xf):
    """Loop of exactly `sec` from material of sec + xf: the tail is equal-power folded over the head."""
    n, m = N(sec), N(xf)
    y = x[:n].copy()
    a = np.arange(m) / m
    wi, wo = np.sin(a * np.pi / 2), np.cos(a * np.pi / 2)
    if x.ndim == 2:
        wi, wo = wi[:, None], wo[:, None]
    y[:m] = x[:m] * wi + x[n:n + m] * wo
    return y
