"""PIER SEVEN - DSP kernels: synth voices, drums, reverb, dynamics (numpy + numba).
Everything a loop goes through is CIRCULAR (the end of the loop flows into its start), so the
rendered loop is sample-exact by construction."""
import numpy as np
from numba import njit
from scipy import signal, fft as sfft

SR = 48000
F = np.float32


def db(x):
    return 10.0 ** (x / 20.0)


def todb(x):
    return 20 * np.log10(np.maximum(x, 1e-12))


def hz(p):
    return 440.0 * 2.0 ** ((np.asarray(p, float) - 69) / 12.0)


# ------------------------------------------------------------------ circular helpers
def circ(fn, x, pre=3.0, loop=True):
    """Run a causal stateful process on a loop in its periodic steady state."""
    if not loop:
        return fn(x)
    n = min(int(pre * SR), x.shape[-1])
    return fn(np.concatenate([x[..., -n:], x], axis=-1))[..., n:]


def sos(x, *a, loop=True):
    s = signal.butter(*a[:1], a[1], a[2], fs=SR, output='sos')
    return circ(lambda y: signal.sosfilt(s, y, axis=-1), x, 1.0, loop).astype(F)


def hp(x, f, order=2, loop=True):
    return sos(x, order, f, 'highpass', loop=loop)


def lp(x, f, order=2, loop=True):
    return sos(x, order, min(f, SR * 0.49), 'lowpass', loop=loop)


def bp(x, lo, hi, order=2, loop=True):
    return sos(x, order, [lo, min(hi, SR * 0.49)], 'bandpass', loop=loop)


def biquad(kind, f, g=0.0, q=0.7):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    if kind == 'peak':
        b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    else:
        s = 2 * np.sqrt(A) * al
        if kind == 'low':
            b = [A * ((A + 1) - (A - 1) * c + s), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - s)]
            a = [(A + 1) + (A - 1) * c + s, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - s]
        else:
            b = [A * ((A + 1) + (A - 1) * c + s), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - s)]
            a = [(A + 1) - (A - 1) * c + s, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - s]
    return np.array(b) / a[0], np.array(a) / a[0]


def eq(x, bands, loop=True):
    for kind, f, g, q in bands:
        b, a = biquad(kind, f, g, q)
        x = circ(lambda y: signal.lfilter(b, a, y, axis=-1), x, 0.5, loop).astype(F)
    return x


def conv(x, ir, loop=True):
    """Stereo convolution; circular for loops."""
    n = x.shape[-1]
    if loop:
        h = np.zeros((2, n), F)
        for k in range(0, ir.shape[-1], n):
            c = ir[:, k:k + n]; h[:, :c.shape[1]] += c
        return sfft.irfft(sfft.rfft(x, axis=-1) * sfft.rfft(h, axis=-1), n, axis=-1).astype(F)
    m = sfft.next_fast_len(n + ir.shape[-1])
    return sfft.irfft(sfft.rfft(x, m, axis=-1) * sfft.rfft(ir, m, axis=-1), m, axis=-1)[..., :n].astype(F)


def drive(x, g, bias=0.0, mix=1.0):
    """tanh saturation at 2x oversampling, unity small-signal gain compensated by level."""
    y = signal.resample_poly(x, 2, 1, axis=-1)
    y = np.tanh(y * g + bias) - np.tanh(bias)
    y = signal.resample_poly(y, 1, 2, axis=-1)[..., :x.shape[-1]]
    r = np.sqrt(np.mean(x ** 2) + 1e-12) / np.sqrt(np.mean(y ** 2) + 1e-12)
    return (x * (1 - mix) + y * r * mix).astype(F)


# ------------------------------------------------------------------ dynamics
@njit(cache=True, fastmath=True)
def _env(d, att, rel):
    out = np.empty_like(d); e = d[0]
    for i in range(d.shape[0]):
        v = d[i]; k = att if v > e else rel
        e += k * (v - e); out[i] = e
    return out


def comp_gain(x, thr, ratio, att=0.01, rel=0.15, knee=6.0):
    lev = todb(np.max(np.abs(x), axis=0) if x.ndim > 1 else np.abs(x))
    over = lev - thr
    gr = np.where(over < -knee / 2, 0, np.where(over > knee / 2, over, (over + knee / 2) ** 2 / (2 * knee))) * (1 / ratio - 1)
    e = _env(-gr.astype(np.float64), 1 - np.exp(-1 / (att * SR)), 1 - np.exp(-1 / (rel * SR)))
    return db(-e).astype(F)


def comp(x, thr, ratio, att=0.01, rel=0.15, knee=6.0, makeup=0.0, loop=True):
    return circ(lambda y: y * comp_gain(y, thr, ratio, att, rel, knee), x, 2.0, loop) * db(makeup)


def multiband(x, thr=(-20, -20, -22), ratio=(2.2, 1.8, 2.0), xo=(150, 2500), loop=True):
    """3-band glue. Bands from complementary FFT-free LR4 splits."""
    lo = lp(lp(x, xo[0], 2, loop), xo[0], 2, loop); rest = x - lo
    hi = hp(hp(rest, xo[1], 2, loop), xo[1], 2, loop); mid = rest - hi
    r = [comp(b, t, k, a, rl, 8, 0, loop) for b, t, k, a, rl in zip((lo, mid, hi), thr, ratio, (0.02, 0.012, 0.004), (0.2, 0.16, 0.1))]
    return (r[0] + r[1] + r[2]).astype(F)


def true_peak(x):
    p = 0.0
    for c in x:
        for i in range(0, len(c), 1 << 20):
            s = c[max(0, i - 64):i + (1 << 20) + 64]
            p = max(p, float(np.max(np.abs(signal.resample_poly(s, 4, 1)))))
    return p


def limiter_gain(x, ceil_db=-1.5, look=0.004, rel=0.09, loop=True):
    """Look-ahead true-peak limiter gain curve (circular)."""
    c = db(ceil_db)
    n = x.shape[-1]
    pk = np.zeros(n, F)
    for ch in x:
        u = signal.resample_poly(np.concatenate([ch, ch[:256] if loop else np.zeros(256, F)]), 4, 1)[:4 * n]
        pk = np.maximum(pk, np.abs(u).reshape(n, 4).max(1))
    need = np.minimum(1.0, c / np.maximum(pk, 1e-9))
    k = int(look * SR) | 1
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    mode = 'wrap' if loop else 'nearest'
    m = minimum_filter1d(need, 2 * k + 1, mode=mode)

    def rls(y):
        return 1 - _env((1 - y).astype(np.float64), 1.0, 1 - np.exp(-1 / (rel * SR)))
    m = circ(rls, m, 2.0, loop)
    return uniform_filter1d(m, k, mode=mode).astype(F)


# ------------------------------------------------------------------ loudness (BS.1770-4)
def kweight(x, loop=True):
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]
    b2, a2 = [1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621]
    return circ(lambda y: signal.lfilter(b2, a2, signal.lfilter(b1, a1, y, axis=-1), axis=-1), x, 0.5, loop)


def loud_blocks(x, win=0.4, hop=0.1, loop=True):
    k = kweight(x, loop) ** 2
    w, h = int(win * SR), int(hop * SR)
    c = np.concatenate([[0.0], np.cumsum(k.sum(0) if k.ndim > 1 else k * 2, dtype=np.float64)])
    i = np.arange(0, max(1, len(c) - 1 - w), h)
    return -0.691 + 10 * np.log10(np.maximum((c[np.minimum(i + w, len(c) - 1)] - c[i]) / w, 1e-12))


def lufs(x, loop=True):
    b = loud_blocks(x, loop=loop)
    b = b[b > -70]
    if not len(b): return -99.0
    e = lambda v: 10 * np.log10(np.mean(10 ** (v / 10)))
    g = e(b) - 10
    return float(e(b[b > g]))


# ------------------------------------------------------------------ subtractive synth
@njit(cache=True, fastmath=True)
def _poly(L, wrap, st, nn, fr, ve, gl, uni, det, spread, ph, wsaw, wsq, wsub, cut, envo, fa, fd, fs, res, drv,
          a, d, s, r, curve, cblk, key, vibd, vibr, noise, out):
    sr = 48000.0
    seed = 12345
    for i in range(st.shape[0]):
        rel = int(r * sr * 5)
        N = nn[i] + rel
        f0 = fr[i]
        amp = ve[i]
        kt = (f0 / 261.6) ** key
        p = np.empty(uni)
        dt0 = np.empty(uni); gL = np.empty(uni); gR = np.empty(uni)
        for u in range(uni):
            p[u] = ph[(i * 7 + u) % ph.shape[0]]
            x = (2.0 * u / (uni - 1) - 1.0) if uni > 1 else 0.0
            dt0[u] = f0 * 2.0 ** (det * x / 1200.0) / sr
            pn = x * spread * (1 if u % 2 == 0 else -1)
            gL[u] = np.cos((pn + 1) * np.pi / 4); gR[u] = np.sin((pn + 1) * np.pi / 4)
        un = 1.0 / np.sqrt(uni)
        ps = 0.0
        z = np.zeros(8)
        env = 0.0; e_rel = 0.0
        g = 0.1; k = 2.0 - 1.9 * res; a1 = 0.0; a2 = 0.0; a3 = 0.0; mul = 1.0
        ka = 1.0 / max(1.0, a * sr); kd = np.exp(-1.0 / (d * sr)); kr = np.exp(-1.0 / (r * sr))
        kfd = np.exp(-1.0 / (fd * sr)); fe = 0.0; fph = 0; de = 1.0
        for j in range(N):
            if j < nn[i]:
                if j * ka < 1.0: env = j * ka
                else:
                    de = de * kd; env = s + (1 - s) * de
                e_rel = env
            else:
                e_rel *= kr; env = e_rel
                if env < 1e-4: break
            # filter envelope
            if j < fa * sr: fe = j / (fa * sr)
            else: fe = fs + (fe - fs) * kfd
            idx = st[i] + j
            if idx < 0:
                if wrap: idx += L
                else: continue
            if idx >= L:
                if wrap: idx %= L
                else: break
            if (j & 15) == 0:
                fc = cut * kt * 2.0 ** (envo * fe * (0.4 + 0.6 * amp)) * curve[idx // cblk]
                if fc > 19000: fc = 19000.0
                if fc < 20: fc = 20.0
                g = np.tan(np.pi * fc / sr)
                a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
                mul = 1.0
                if gl[i] != 0.0: mul = 2.0 ** (gl[i] * np.exp(-j / (0.045 * sr)) / 12.0)
                if vibd > 0: mul *= 2.0 ** (vibd * min(1.0, j / (0.35 * sr)) * np.sin(2 * np.pi * vibr * j / sr + i) / 1200.0)
            xl = 0.0; xr = 0.0
            for u in range(uni):
                dt = dt0[u] * mul
                q = p[u]
                v = 0.0
                # polyBLEP saw
                t = 0.0
                if q < dt:
                    y = q / dt; t = y + y - y * y - 1.0
                elif q > 1 - dt:
                    y = (q - 1) / dt; t = y * y + y + y + 1.0
                sw = 2 * q - 1 - t
                v = wsaw * sw
                if wsq > 0:
                    q2 = q + 0.5
                    if q2 >= 1: q2 -= 1
                    t2 = 0.0
                    if q2 < dt:
                        y = q2 / dt; t2 = y + y - y * y - 1.0
                    elif q2 > 1 - dt:
                        y = (q2 - 1) / dt; t2 = y * y + y + y + 1.0
                    v += wsq * (sw - (2 * q2 - 1 - t2))
                xl += v * gL[u]; xr += v * gR[u]
                q += dt
                if q >= 1: q -= 1
                p[u] = q
            xl *= un; xr *= un
            if wsub > 0:
                ps += f0 * mul / sr
                if ps >= 1: ps -= 1
                sb = np.sin(2 * np.pi * ps) * wsub
                xl += sb; xr += sb
            if noise > 0:
                seed = (seed * 1103515245 + 12345) & 0x7fffffff
                xl += noise * (seed / 1073741824.0 - 1)
                seed = (seed * 1103515245 + 12345) & 0x7fffffff
                xr += noise * (seed / 1073741824.0 - 1)
            for c in range(2):
                x = xl if c == 0 else xr
                if drv > 0: x = np.tanh(x * (1 + drv))
                o = c * 4
                v3 = x - z[o + 1]; v1 = a1 * z[o] + a2 * v3; v2 = z[o + 1] + a2 * z[o] + a3 * v3
                z[o] = 2 * v1 - z[o]; z[o + 1] = 2 * v2 - z[o + 1]
                x = v2
                v3 = x - z[o + 3]; v1 = a1 * z[o + 2] + a2 * v3; v2 = z[o + 3] + a2 * z[o + 2] + a3 * v3
                z[o + 2] = 2 * v1 - z[o + 2]; z[o + 3] = 2 * v2 - z[o + 3]
                out[c, idx] += v2 * env * amp


def poly(notes, spb, L, loop=True, uni=5, det=14, spread=0.8, saw=1.0, sq=0.0, sub=0.0, cut=900, envo=2.0, fa=0.003, fd=0.18,
         fs=0.15, res=0.35, drv=0.0, a=0.004, d=0.4, s=0.7, r=0.06, curve=None, key=0.35, vib=0.0, vibr=5.2, noise=0.0, glide=False, seed=1, human=0.002):
    """notes: [(beat, dur, pitch, vel)] -> stereo buffer. curve: array of cutoff multipliers over the cue."""
    rg = np.random.default_rng(seed)
    if not notes: return np.zeros((2, L), F)
    nt = sorted(notes)
    st = np.array([int((n[0] * spb + rg.normal(0, human)) * SR) for n in nt], np.int64)
    if not loop: st = np.maximum(st, 0)
    nn = np.array([max(64, int(n[1] * spb * SR)) for n in nt], np.int64)
    pi = np.array([n[2] for n in nt], float)
    gl = np.zeros(len(nt))
    if glide:
        for i in range(1, len(nt)):
            if nt[i][0] - (nt[i - 1][0] + nt[i - 1][1]) < 0.1 and abs(pi[i - 1] - pi[i]) <= 12: gl[i] = pi[i - 1] - pi[i]
    if curve is None: curve = np.ones(2)
    cb = int(np.ceil(L / len(curve)))
    out = np.zeros((2, L), np.float64)
    _poly(L, loop, st, nn, hz(pi), np.array([n[3] for n in nt], float), gl, uni, float(det), spread, rg.random(97), saw, sq, sub, float(cut), float(envo),
          fa, fd, fs, res, drv, a, d, s, r, np.asarray(curve, float), cb, key, float(vib), vibr, noise, out)
    return out.astype(F)


# ------------------------------------------------------------------ plucked string (distorted chug)
@njit(cache=True, fastmath=True)
def _ks(L, wrap, st, nn, fr, ve, mute, exc, out):
    sr = 48000.0
    for i in range(st.shape[0]):
        per = sr / fr[i] - 0.5
        n0 = int(per); fra = per - n0
        buf = np.zeros(n0 + 2)
        lpz = 0.0
        damp = mute[i]
        # excitation: filtered noise burst, pick position comb
        for k in range(n0 + 1):
            x = exc[(i * 911 + k) % exc.shape[0]]
            lpz += 0.55 * (x - lpz); buf[k] = lpz
        pp = max(2, int(n0 * 0.13))
        for k in range(n0, pp, -1): buf[k] -= 0.8 * buf[k - pp]
        w = 0; prev = 0.0
        t60 = 2.8 * (1 - damp) + 0.16 * damp
        fb = 10.0 ** (-3.0 * per / sr / t60)
        br = 0.5 * damp + 0.12 * (1 - damp)
        M = n0 + 1
        N = nn[i] + int(0.06 * sr)
        for j in range(N):
            r0 = w; r1 = w + 1
            if r1 >= M: r1 -= M
            v = buf[r0] * (1 - fra) + buf[r1] * fra
            y = v * (1 - br) + prev * br; prev = v
            buf[w] = y * fb
            w = r1
            g = 1.0
            if j > nn[i]: g = 1 - (j - nn[i]) / (0.06 * sr)
            idx = st[i] + j
            if idx < 0:
                if not wrap: continue
                idx += L
            if idx >= L:
                if not wrap: break
                idx %= L
            out[idx] += v * g * ve[i]


_CAB = None


def cab(x, loop=True):
    global _CAB
    if _CAB is None:
        f = [0, 60, 90, 130, 300, 450, 900, 1800, 2600, 4000, 5200, 7000, 24000]
        g = [-60, -14, 0, 2.5, -1, -4, -1, 3, 4, 0, -10, -34, -80]
        _CAB = signal.firwin2(2047, np.array(f) / 24000, db(np.array(g, float)))
    ir = np.stack([_CAB, _CAB]).astype(F)
    return np.roll(conv(x, ir, loop), -1023, -1) if loop else conv(x, ir, loop)


def chug(notes, spb, L, loop=True, gain=22.0, seed=3, fifth=True):
    """Double-tracked, drop-tuned distorted string. notes with dur < 0.4 beat are palm-muted."""
    outs = []
    for side in range(2):
        rg = np.random.default_rng(seed + side * 77)
        st, nn, fr, ve, mu = [], [], [], [], []
        for b, d, p, v in sorted(notes):
            t = (b * spb + rg.normal(0, 0.0035)) * SR
            dt = 2 ** (rg.normal(0, 4) / 1200)
            for iv, g in ((0, 1.0), (7, 0.75), (12, 0.4)) if fifth else ((0, 1.0),):
                st.append(int(max(0, t) if not loop else t)); nn.append(int(d * spb * SR * 0.95)); fr.append(float(hz(p + iv)) * dt); ve.append(v * g)
                mu.append(1.0 if d < 0.4 else 0.0)
        o = np.zeros(L)
        _ks(L, loop, np.array(st, np.int64), np.array(nn, np.int64), np.array(fr), np.array(ve), np.array(mu), rg.normal(0, 1, 4096), o)
        outs.append(o)
    x = np.stack(outs).astype(F)
    x /= np.sqrt(np.mean(x ** 2)) * 6 + 1e-9
    x = hp(x, 95, 2, loop)
    y = signal.resample_poly(x, 2, 1, axis=-1)
    y = np.tanh(y * gain); y = np.tanh(y * 1.6 + 0.15) - np.tanh(0.15)
    x = signal.resample_poly(y, 1, 2, axis=-1)[:, :L].astype(F)
    return cab(x, loop)


# ------------------------------------------------------------------ time-varying filter
@njit(cache=True, fastmath=True)
def _svf(x, fc, blk, q, mode):
    out = np.empty_like(x); z1 = 0.0; z2 = 0.0; k = 1 / q
    g = 0.0; a1 = a2 = a3 = 0.0
    for i in range(x.shape[0]):
        if i % 16 == 0:
            g = np.tan(np.pi * min(20000.0, max(20.0, fc[min(fc.shape[0] - 1, i // blk)])) / 48000.0)
            a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
        v3 = x[i] - z2; v1 = a1 * z1 + a2 * v3; v2 = z2 + a2 * z1 + a3 * v3
        z1 = 2 * v1 - z1; z2 = 2 * v2 - z2
        out[i] = v2 if mode == 0 else (v1 * k if mode == 1 else x[i] - k * v1 - v2)
    return out


def svf(x, fc, q=0.8, mode=0):
    fc = np.asarray(fc, float); blk = int(np.ceil(x.shape[-1] / len(fc)))
    return np.stack([_svf(c.astype(np.float64), fc, blk, q, mode) for c in x]).astype(F)


# ------------------------------------------------------------------ one-shots
def _t(d): return np.arange(int(d * SR)) / SR


def _nz(rg, n): return rg.normal(0, 1, n)


def _fin(x, pk=1.0, fade=0.01):
    x = np.atleast_2d(x)
    if x.shape[0] == 1: x = np.vstack([x, x])
    k = int(fade * SR); x[:, -k:] *= np.linspace(1, 0, k)
    return (x / (np.max(np.abs(x)) + 1e-9) * pk).astype(F)


def modal(rg, dur, partials, noise=0.25, nlo=1500, nhi=9000, bright=1.0, w=0.35):
    """Damped inharmonic partials + contact noise (struck metal). partials: (Hz, amp, t60)."""
    t = _t(dur); o = np.zeros((2, len(t)))
    for f, a, d in partials:
        f *= 2 ** (rg.normal(0, 8) / 1200)
        if f > 19000: continue
        pn = rg.uniform(-w, w); e = np.exp(-6.91 * t / d)
        bt = 1 + 0.12 * np.sin(2 * np.pi * rg.uniform(1.5, 6) * t + rg.uniform(0, 6))
        s = np.sin(2 * np.pi * f * t + rg.uniform(0, 6.28)) * e * a * bt
        o[0] += s * (1 - pn); o[1] += s * (1 + pn)
    n = bp(np.stack([_nz(rg, len(t)), _nz(rg, len(t))]), nlo, nhi, 1, loop=False) * np.exp(-t / 0.012)
    o = o * bright + n * noise * np.max(np.abs(o))
    o[:, :48] *= np.linspace(0, 1, 48)
    return o


PLATE = [1, 1.52, 2.03, 2.71, 3.17, 4.12, 5.05, 5.93, 7.31, 8.87, 10.9, 13.2]


def metal(rg, f, dur=1.6, t60=1.1, tilt=0.8, noise=0.3):
    ps = [(f * r * (1 + rg.normal(0, 0.012)), (k + 1) ** -tilt * rg.uniform(0.6, 1.2), t60 / (1 + 0.28 * k)) for k, r in enumerate(PLATE)]
    return _fin(modal(rg, dur, ps, noise))


def kick(rg, f0=46, punch=1.0, dur=0.5, click=0.35, dr=2.2):
    t = _t(dur)
    f = f0 + 150 * punch * np.exp(-t / 0.011) + 48 * np.exp(-t / 0.045)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (dur * 0.34)) * np.minimum(1, t / 0.0008)
    n = bp(_nz(rg, len(t)), 1800, 7000, 1, loop=False) * np.exp(-t / 0.0035)
    x = np.tanh(x * dr) + click * n / (np.max(np.abs(n)) + 1e-9)
    return _fin(x)


def boom(rg, f0=31, dur=2.4):
    t = _t(dur)
    f = f0 + 45 * np.exp(-t / 0.06)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (dur * 0.28)) * np.minimum(1, t / 0.003)
    n = lp(_nz(rg, len(t)), 260, 2, loop=False) * np.exp(-t / 0.12)
    return _fin(np.tanh(1.5 * x) + 0.4 * n / np.max(np.abs(n)), fade=0.1)


def drumhit(rg, f=78, dur=0.9, skin=0.5):
    """Big skin drum: two-mode body, slap noise."""
    t = _t(dur); o = np.zeros((2, len(t)))
    for r, a, d in ((1, 1, 0.55), (1.59, 0.45, 0.3), (2.14, 0.3, 0.22), (2.65, 0.18, 0.16), (3.4, 0.1, 0.1)):
        fr = f * r * (1 + 0.35 * np.exp(-t / 0.018)) * (1 + rg.normal(0, .004))
        o += np.sin(2 * np.pi * np.cumsum(fr) / SR + rg.uniform(0, .4)) * a * np.exp(-t / (d * dur * 0.55))
    n = np.stack([bp(_nz(rg, len(t)), 500, 4200, 1, loop=False) for _ in range(2)]) * np.exp(-t / 0.018)
    o = np.tanh(o * 1.4) + skin * n / np.max(np.abs(n))
    o[:, :40] *= np.linspace(0, 1, 40)
    return _fin(o)


def snare(rg, f=178, dur=0.42, plate=0.35, snap=1.0):
    t = _t(dur); ch = []
    body = np.sin(2 * np.pi * np.cumsum(f + 90 * np.exp(-t / 0.012)) / SR) * np.exp(-t / 0.055)
    for _ in range(2):
        n = _nz(rg, len(t))
        a = bp(n, 1400, 9500, 1, loop=False) * (np.exp(-t / 0.05) + 0.25 * np.exp(-t / 0.14))
        ch.append(body * 0.9 + snap * a / np.max(np.abs(a)))
    o = np.stack(ch)
    m = metal(rg, 520, dur, 0.22, 0.6, 0.2)
    return _fin(np.tanh((o + plate * m) * 1.8))


def hat(rg, dur=0.06, op=False):
    d = 0.34 if op else dur; t = _t(d + 0.02); o = []
    for _ in range(2):
        x = sum(np.sign(np.sin(2 * np.pi * f * rg.uniform(0.99, 1.01) * t + rg.uniform(0, 6))) for f in (2053, 3067, 4091, 5407, 6151, 8423))
        x = x * 0.5 + _nz(rg, len(t)) * 1.6
        o.append(hp(x, 7000, 3, loop=False) * np.exp(-t / (d * 0.33)))
    return _fin(np.stack(o))


def chain(rg, dur=0.5, n=16):
    o = np.zeros((2, int((dur + 0.3) * SR)))
    for _ in range(n):
        g = metal(rg, rg.uniform(1300, 3800), 0.18, 0.1, 0.4, 0.5)
        k = int(rg.beta(1.3, 2.2) * dur * SR); o[:, k:k + g.shape[1]] += g * rg.uniform(0.2, 1)
    return _fin(o)


def hiss(rg, dur=0.7):
    t = _t(dur)
    x = np.stack([_nz(rg, len(t)) for _ in range(2)])
    x = svf(x, np.interp(np.linspace(0, 1, 200), [0, .08, 1], [900, 6500, 1600]), 1.1, 1)
    return _fin(x * np.minimum(1, t / 0.02) * np.exp(-t / (dur * 0.35)))


def crash(rg, dur=2.6, f=310):
    t = _t(dur); o = []
    for _ in range(2):
        x = _nz(rg, len(t)) * 0.8
        for _k in range(26): x += np.sin(2 * np.pi * rg.uniform(f * 3, 11000) * t + rg.uniform(0, 6)) * 0.35
        o.append(hp(x, 2200, 2, loop=False) * (np.exp(-t / 0.5) + 0.5 * np.exp(-t / 0.09)))
    return _fin(np.stack(o), fade=0.2)


def impact(rg, f=150):
    b = boom(rg, 33, 2.8); m = metal(rg, f, 2.8, 2.0, 0.9, 0.3); c = crash(rg, 2.8)
    d = drumhit(rg, 62, 1.0, 0.7); n = b.shape[1]
    o = b * 1.0 + m[:, :n] * 0.28 + c[:, :n] * 0.22
    o[:, :d.shape[1]] += d * 0.8
    return _fin(np.tanh(o * 1.3), fade=0.2)


def riser(rg, dur, root=50, lo=250, hi=9000, tone=0.5):
    n = int(dur * SR); u = np.linspace(0, 1, n)
    x = np.stack([_nz(rg, n) for _ in range(2)])
    fc = lo * (hi / lo) ** (np.linspace(0, 1, 800) ** 1.4)
    o = svf(x, fc, 2.2, 1); o /= np.max(np.abs(o))
    for k in range(6):
        f = hz(root + 12 * (k % 3) + rg.normal(0, .12)) * 2 ** (u ** 2)
        s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR + rg.uniform(0, 6)); o[k % 2] += s * tone * 0.18
    o = svf(o, np.linspace(600, 16000, 400), 0.8, 0)
    trem = 1 - 0.35 * u * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(6 + 10 * u) / SR))
    return _fin(o * u ** 2.2 * trem, fade=0.004)


def place(buf, s, t, g=1.0, pan=0.0, loop=True):
    """Mix one-shot s into buf at t seconds (wraps for loops)."""
    L = buf.shape[1]; i = int(round(t * SR)); n = s.shape[1]
    gl, gr = g * min(1, 1 - pan), g * min(1, 1 + pan)
    if not loop:
        if i < 0: s = s[:, -i:]; n = s.shape[1]; i = 0
        n = min(n, L - i)
        if n > 0: buf[0, i:i + n] += s[0, :n] * gl; buf[1, i:i + n] += s[1, :n] * gr
        return
    i %= L; k = 0
    while k < n:
        m = min(n - k, L - i)
        buf[0, i:i + m] += s[0, k:k + m] * gl; buf[1, i:i + m] += s[1, k:k + m] * gr
        k += m; i = 0


def slow(rg, n, L, lo=0.0, hi=1.0, k=9):
    """Slow periodic random curve (n points over the loop)."""
    u = np.linspace(0, 1, n, endpoint=False); y = np.zeros(n)
    for h in range(1, k + 1): y += np.sin(2 * np.pi * (h * u + rg.random())) * rg.uniform(.4, 1) / h ** 0.5
    y = (y - y.min()) / (y.max() - y.min())
    return lo + (hi - lo) * y


def bowed_metal(rg, L, freqs, q=900, loop=True):
    """Noise-driven resonator bank: bowed plates and pipes. freqs: [(Hz, amp)]."""
    o = np.zeros((2, L), F)
    for f, a in freqs:
        for c in range(2):
            x = _nz(rg, L); r = np.exp(-np.pi * (f / q + 0.6) / SR); w = 2 * np.pi * f * 2 ** (rg.normal(0, 5) / 1200) / SR
            y = circ(lambda z: signal.lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], z), x, 3.0, loop)
            y = y / np.sqrt(np.mean(y ** 2))
            e = np.interp(np.arange(L), np.linspace(0, L, 257), np.append(e0 := slow(rg, 256, L) ** 1.8, e0[0]))
            o[c] += (y * e * a).astype(F)
    return o


def grains(rg, L, src, rate, spb, curve=None, loop=True, dur=(0.03, 0.12)):
    """Granular foundry texture from a list of one-shots."""
    o = np.zeros((2, L), F)
    for _ in range(int(rate * L / SR)):
        s = src[rg.integers(len(src))]; n = int(rg.uniform(*dur) * SR); k = rg.integers(0, max(1, s.shape[1] - n))
        g = s[:, k:k + n] * np.hanning(min(n, s.shape[1] - k))
        t = rg.random() * L / SR
        a = 1.0 if curve is None else curve[int(t / (L / SR) * len(curve)) % len(curve)]
        place(o, g.astype(F), t, a * rg.uniform(.2, 1), rg.uniform(-.8, .8), loop)
    return o


@njit(cache=True, fastmath=True)
def _sing(L, wrap, i0, n, f0, depth, rate, ph0, jit, gl, gr, env, blk, out, form, breath, nz):
    """One singer: harmonics of a gliding voice weighted by the formants of the vowel, vibrato that sets in late."""
    K = int(min(28, 5200.0 / f0)); ph = ph0; att = 0.22 * 48000; rel = 0.32 * 48000; tot = n + int(rel); dt = 1 / 48000.0
    amp = np.zeros(K + 1)
    for j in range(tot):
        t = j * dt
        if (j & 63) == 0:
            v = min(1.0, max(0.0, (t - 0.35) / 0.8)); f = f0 * 2.0 ** ((depth * v * np.sin(6.2832 * rate * t + ph0 * 3) + 9 * jit[(j >> 10) % jit.shape[0]] - 22 * np.exp(-t / 0.07)) / 1200)
            q = ((i0 + j) // blk) % env.shape[0]; e = env[q]
            for k in range(1, K + 1):
                a = 0.0; fk = f * k
                for m in range(form.shape[0]):
                    d = (fk - form[m, 0]) / form[m, 2]; a += form[m, 1] / (1 + d * d)
                amp[k] = a / k ** (1.25 - 0.35 * e)
            g = e ** 1.2
        ph += 6.28318530718 * f * dt
        w = 1.0
        if j < att: w = 0.5 - 0.5 * np.cos(np.pi * j / att)
        if j > n: u = 1 - (j - n) / rel; w *= u * u
        y = 0.0
        for k in range(1, K + 1): y += amp[k] * np.sin(ph * k)
        y = (y + breath * nz[(j + i0) % nz.shape[0]]) * w * g
        i = i0 + j
        if wrap: i %= L
        elif i < 0 or i >= L: continue
        out[0, i] += y * gl; out[1, i] += y * gr


VOWEL = {'ah': [(640, 1.0, 110), (1090, .62, 120), (2550, .16, 180), (3150, .12, 220)], 'oh': [(430, 1.0, 90), (800, .5, 100), (2550, .07, 180), (3050, .05, 220)]}


def choir(notes, spb, L, loop=True, cc=None, seed=1, singers=6):
    """A choir section from individually modelled singers (own pitch drift, vibrato, onset, place), darker when soft."""
    rg = np.random.default_rng(seed); out = np.zeros((2, L)); nb = 2048; B = L / SR / spb
    env = np.ones(nb) if cc is None else np.clip(cc((np.arange(nb) + .5) / nb * B), .02, 1.0).astype(float); blk = int(np.ceil(L / nb))
    nz = np.convolve(rg.normal(0, 1, 48000), np.hanning(12), 'same'); nz /= np.std(nz)
    for b, d, p, v in sorted(notes):
        form = np.array(VOWEL['ah' if v > .72 else 'oh'], float); form[:, 0] *= 1.12 if p >= 60 else .97
        for k in range(singers):
            i0 = int((b * spb + rg.uniform(-.02, .05)) * SR); pan = rg.uniform(-.8, .8); g = v * rg.uniform(.7, 1) / singers
            _sing(L, loop, i0 if loop else max(0, i0), int(d * spb * SR * .97), float(hz(p)) * 2 ** (rg.normal(0, 7) / 1200), rg.uniform(14, 34), rg.uniform(4.7, 5.7), rg.uniform(0, 6.28),
                  np.convolve(rg.normal(0, 1, 512), np.hanning(7) / 3.5, 'same'), g * min(1, 1 - pan), g * min(1, 1 + pan), env, blk, out, form, .02, nz)
    return out.astype(F)


def hall_ir(seed=7, rt=(3.4, 2.5, 1.0), pre=0.024, size=1.0, metal_amt=0.004):
    """Big steel hall: sparse early reflections, 3-band diffuse tail, faint sheet-metal modes."""
    rg = np.random.default_rng(seed); n = int(min(5.0, rt[0] * 1.15) * SR); t = np.arange(n) / SR
    out = []
    ers = [(rg.uniform(0.004, 0.085) * size, rg.uniform(.3, 1) * rg.choice([-1, 1])) for _ in range(26)]
    for c in range(2):
        w = _nz(rg, n)
        a = lp(w, 320, 1, loop=False) * 1.3; h = hp(w, 3600, 1, loop=False) * 0.55; m = w - lp(w, 320, 1, loop=False) - hp(w, 3600, 1, loop=False)
        y = a * np.exp(-6.91 * t / rt[0]) + m * np.exp(-6.91 * t / rt[1]) + h * np.exp(-6.91 * t / rt[2])
        y *= 1 - np.exp(-t / 0.02)
        for _ in range(40):
            f = rg.uniform(180, 2600); y += metal_amt * np.sin(2 * np.pi * f * t + rg.uniform(0, 6)) * np.exp(-6.91 * t / rg.uniform(.8, 2.4))
        e = np.zeros(n)
        for d, g in ers:
            i = int((d * (1 + rg.uniform(-.08, .08))) * SR); e[i:i + 9] += g * np.hanning(9) * 3.2 * np.exp(-d / 0.05)
        y = np.concatenate([np.zeros(int(pre * SR)), (y + lp(e, 7000, 1, loop=False))])[:n]
        out.append(y)
    x = np.stack(out)
    k = int(.05 * SR); x[:, -k:] *= np.linspace(1, 0, k)
    return (x / np.sqrt(np.sum(x ** 2) / 2)).astype(F)
