"""assets/audio/sfx/qc.py - measured quality control for the rendered effects (owner: audio designer).

    python assets/audio/sfx/qc.py OUTDIR [id ...]

Reads the master WAVs, checks them against per-family design targets (band energy, attack, crest,
DC, end clicks, loop seams, variant difference) and draws waveform + log spectrogram sheets.
Exits non-zero when a target is missed.
"""
import json
import os
import sys

import numpy as np
import soundfile as sf
from scipy.signal import stft

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
BANDS = dict(sub=(18, 70), low=(70, 250), lomid=(250, 900), mid=(900, 3000), pres=(3000, 7000), air=(7000, 20000))

# id -> (metric, op, value): what each sound must do to its job. Shares are % of energy per band.
TARGETS = {
    'cannon': [('sub', '>', 30), ('attack', '<', 6), ('f_sub', '<', 60), ('dur', '>', 2.4), ('t20', '>', 0.45)],
    'cannon_tail': [('dur', '>', 3.0), ('width', '>', 0.15)],
    'rifle': [('attack', '<', 3), ('sub', '<', 25), ('crest', '>', 11), ('hf', '>', 4)],
    'enemy_gun': [('attack', '<', 3), ('sub', '<', 12), ('hf', '>', 5)],
    'heavy_rotary': [('attack', '<', 4), ('dur', '<', 0.45)],
    'qb': [('attack', '<', 8), ('hf', '>', 2), ('t20', '<', 0.6)],
    'explosion_large': [('sub', '>', 35), ('f_sub', '<', 50), ('dur', '>', 3.0)],
    'explosion_small': [('sub', '>', 12), ('attack', '<', 8)],
    'explosion_far': [('hf', '<', 6)],
    'heavy_stomp': [('sub', '>', 45), ('f_sub', '<', 45)],
    'land': [('sub', '>', 30), ('f_sub', '<', 55)],
    'thunder_near': [('dur', '>', 3.5), ('attack', '<', 90)],
    'thunder_far': [('hf', '<', 1), ('dur', '>', 4), ('small', '>', -12)],
    'whiz': [('attack', '<', 4), ('sub', '<', 6)],
    'ricochet': [('sub', '<', 6)],
    'blade': [('attack', '<', 180), ('hf', '>', 4)],
    'hit_confirm': [('dur', '<', 0.26), ('sub', '<', 5)],
}


def bands_of(m):
    X = np.abs(np.fft.rfft(m)) ** 2
    f = np.fft.rfftfreq(len(m), 1 / 48000)
    tot = np.sum(X[(f > 18) & (f < 20000)]) + 1e-20
    b = {k: 100 * float(np.sum(X[(f >= a) & (f < c)]) / tot) for k, (a, c) in BANDS.items()}
    lo = (f > 18) & (f < 85)      # where the sub sits
    b['f_sub'] = float(np.sum(X[lo] * f[lo]) / (np.sum(X[lo]) + 1e-20))
    b['hf'] = b['pres'] + b['air']
    b['small'] = 10 * float(np.log10(np.sum(X[(f >= 200) & (f < 20000)]) / tot + 1e-9))      # what a laptop speaker keeps (dB)
    return b


def measure(x, loop=False):
    m = x if x.ndim == 1 else x.mean(1)
    pk = np.max(np.abs(x))
    q = bands_of(m)
    a = np.abs(m)
    q['peak'] = 20 * np.log10(pk + 1e-9)
    q['crest'] = float(20 * np.log10(pk / np.sqrt(np.mean(x * x))))
    q['attack'] = float(1000 * np.argmax(a > 0.7 * a.max()) / 48000)
    q['dur'] = len(m) / 48000
    w = 960
    e = np.sqrt(np.convolve(m * m, np.ones(w) / w, 'same'))
    i = int(np.argmax(e))
    after = np.flatnonzero(e[i:] < e[i] * 0.1)
    q['t20'] = float((after[0] if len(after) else len(m) - i) / 48000)
    q['dc'] = float(20 * np.log10(abs(np.mean(m)) + 1e-9))
    if loop:
        d = np.abs(np.diff(np.concatenate([m[-2000:], m[:2000]])))
        q['seam'] = float(d[1999] / (np.percentile(d, 99.5) + 1e-12))      # step at the join vs. normal steps
        r = lambda s: np.sqrt(np.mean(s * s)) + 1e-9
        w = np.array([r(m[i:i + 4800]) for i in range(0, len(m) - 4799, 4800)])
        steps = np.abs(20 * np.log10(w[1:] / w[:-1]))                      # natural 100 ms level steps
        q['seam_db'] = float(abs(20 * np.log10(w[0] / w[-1])) - max(3.0, np.percentile(steps, 95)))
        ex = [r(m[i:i + 24000]) for i in range(0, len(m) - 24000, 24000)]
        q['lufs_range'] = float(20 * np.log10(max(ex) / min(ex)))
    else:
        d2 = np.abs(np.diff(m, 2))                                         # isolated steps late in the tail = a layer cut off
        w = 480
        blk = d2[len(m) // 4:][:len(d2[len(m) // 4:]) // w * w].reshape(-1, w)
        if len(blk) > 8:
            pk_, md = blk.max(1), np.median(blk, 1) + 1e-7
            nb = np.maximum(np.roll(md, 1), np.roll(md, -1))
            lone = (pk_ / nb > 60) & (np.sum(blk > pk_[:, None] * 0.3, 1) <= 3)
            q['ticks'] = int(np.sum(lone & (pk_ > 0.0005)))
        q['end'] = float(20 * np.log10(np.max(a[-48:]) + 1e-9))
        q['start'] = float(20 * np.log10(a[0] + 1e-9))
    if x.ndim == 2:
        s, mm = (x[:, 0] - x[:, 1]) / 2, m
        q['width'] = float(np.sqrt(np.mean(s * s)) / (np.sqrt(np.mean(mm * mm)) + 1e-9))
    return q


def main(out, ids):
    from recipes import SOUNDS
    os.makedirs(out, exist_ok=True)
    ids = ids or list(SOUNDS)
    res, bad = {}, []
    for id in ids:
        D = SOUNDS[id]
        vs = []
        for k in range(D['n']):
            x, _ = sf.read(os.path.join(HERE, 'work', f'{id}_{k + 1}.wav'))
            q = measure(x, bool(D['loop']))
            res[f'{id}_{k + 1}'] = {a: round(b, 2) for a, b in q.items()}
            vs.append(x if x.ndim == 1 else x.mean(1))
            t = [('dc', '<', -55)] + ([] if any(m == 'small' for m, _, _ in TARGETS.get(id, [])) else [('small', '>', -8.5)])
            t += [('seam', '<', 1.6), ('seam_db', '<', 0)] if D['loop'] else [('end', '<', -50), ('start', '<', -20)] + ([('ticks', '<', 1)] if 'ticks' in q else [])
            for m, op, v in t + TARGETS.get(id, []):
                if not (q[m] > v if op == '>' else q[m] < v):
                    bad.append(f'{id}_{k + 1}: {m} {q[m]:.2f} (want {op} {v})')
        for a in range(len(vs)):
            for b in range(a):
                n = min(len(vs[a]), len(vs[b]))
                c = abs(np.corrcoef(vs[a][:n], vs[b][:n])[0, 1])
                if c > 0.97:
                    bad.append(f'{id}: variants {b + 1} / {a + 1} nearly identical (r = {c:.2f})')
    json.dump(res, open(os.path.join(out, 'qc.json'), 'w'), indent=0)
    keys = ['dur', 'crest', 'attack', 't20', 'sub', 'low', 'lomid', 'mid', 'pres', 'air', 'f_sub', 'small']
    print(f'{"":20s}' + ''.join(f'{k:>8s}' for k in keys))
    for n, q in res.items():
        print(f'{n:20s}' + ''.join(f'{q.get(k, 0):8.1f}' for k in keys) + (f'  seam {q["seam"]:.2f} / {q["seam_db"]:+.1f} dB, range {q["lufs_range"]:.1f}' if 'seam' in q else ''))
    print('\n'.join(['MISSED TARGETS:'] + bad) if bad else 'all design targets met')
    draw(out, ids)
    return not bad


def draw(out, ids, per=20):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    for p in range(0, len(ids), per):
        g = ids[p:p + per]
        rows = (len(g) + 4) // 5
        fig, ax = plt.subplots(rows * 2, 5, figsize=(20, rows * 4.1), gridspec_kw=dict(height_ratios=[1, 2.4] * rows), squeeze=False)
        for a in ax.flat:
            a.axis('off')
        for i, id in enumerate(g):
            x, sr = sf.read(os.path.join(HERE, 'work', f'{id}_1.wav'))
            m = x if x.ndim == 1 else x.mean(1)
            a, b = ax[(i // 5) * 2, i % 5], ax[(i // 5) * 2 + 1, i % 5]
            a.axis('on')
            b.axis('on')
            a.plot(np.arange(len(m)) / sr, m, lw=0.4, color='#c04a10')
            a.set_ylim(-1, 1)
            a.set_xlim(0, len(m) / sr)
            a.set_title(id, fontsize=10)
            a.tick_params(labelsize=6)
            n = 512 if len(m) < sr * 0.7 else 2048
            f, t, Z = stft(m, sr, nperseg=n, noverlap=n * 7 // 8, nfft=max(4096, n))
            S = 20 * np.log10(np.abs(Z) + 1e-7)
            S -= S.max()
            b.pcolormesh(t[::max(1, len(t) // 500)], f[2:], S[2:, ::max(1, len(t) // 500)], vmin=-75, vmax=0, cmap='magma', shading='nearest')
            b.set_yscale('log')
            b.set_ylim(25, 18000)
            b.set_xlim(0, len(m) / sr)
            b.tick_params(labelsize=6)
        fig.tight_layout(pad=0.6)
        fig.savefig(os.path.join(out, f'sheet_{p // per + 1}.png'), dpi=70)
        plt.close(fig)


if __name__ == '__main__':
    sys.exit(0 if main(sys.argv[1], sys.argv[2:]) else 1)
