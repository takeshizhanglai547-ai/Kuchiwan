"""Measure and draw rendered cues:  python analyze.py [cue ...] [--out DIR]
Works on the DECODED game files (what the player hears), not on the WAV masters. Per cue: integrated LUFS and
true peak (ffmpeg ebur128), third-octave balance vs. the reference curve, section energy, loop-seam jump, onset density,
chroma vs. key, kick/bass overlap; PNG with waveform, loudness, log spectrogram, balance."""
import json
import os
import re
import subprocess
import sys
import tempfile
import numpy as np
import soundfile as sf
from scipy import signal
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import dsp
from dsp import SR
from engine import HERE, Cue, opus_decode as decode

NOTE = 'C Db D Eb E F Gb G Ab A Bb B'.split()


def ebur(x):
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, x.T, SR, 'FLOAT')
        e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', t.name, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    s = e[e.rindex('Summary'):]
    return float(re.search(r'I:\s+(-?[\d.]+)', s)[1]), float(re.search(r'Peak:\s+(-?[\d.]+)', s)[1]), float(re.search(r'LRA:\s+(-?[\d.]+)', s)[1])


def onsets(x):
    f, t, S = signal.stft(x.mean(0), SR, nperseg=1024, noverlap=768); M = np.log1p(200 * np.abs(S))
    fl = np.maximum(0, np.diff(M, axis=1)).mean(0); th = signal.medfilt(fl, 61) * 1.35 + .004
    pk, _ = signal.find_peaks(fl, height=th, distance=12)
    return t[1:][pk]


def chroma(x):
    """Tonal energy per pitch class: only spectrogram ridges that last (drums and noise drop out)."""
    f, t, S = signal.stft(x.mean(0), SR, nperseg=16384, noverlap=12288); M = np.abs(S[:1400]); c = np.zeros(12)
    from scipy.ndimage import median_filter
    H = median_filter(M, (1, 7)); H = np.where(H > 2.5 * median_filter(M, (15, 1)), H, 0).sum(1)
    for a, p in zip(f, H):
        if 110 < a < 2100: c[int(round(69 + 12 * np.log2(a / 440))) % 12] += p
    return c / (c.max() + 1e-12)


def codec_error(a, b):
    """Median / 95th percentile absolute error (dB) of third-octave band energy per 43 ms frame, bands within 50 dB of the frame peak."""
    f, _, A = signal.stft(a.mean(0), SR, nperseg=2048); B = signal.stft(b.mean(0), SR, nperseg=2048)[2]
    ed = 100 * 2.0 ** (np.arange(0, 22) / 3); n = min(A.shape[1], B.shape[1]); D = []
    lv = lambda S: np.stack([10 * np.log10((np.abs(S[(f >= x) & (f < y), :n]) ** 2).sum(0) + 1e-14) for x, y in zip(ed, ed[1:])])
    p, q = lv(A), lv(B); d = np.abs(p - q)[p > p.max(0) - 50]
    return float(np.median(d)), float(np.percentile(d, 95))


def main():
    argv = sys.argv[1:]; out = os.path.join(HERE, 'work')
    if '--out' in argv: i = argv.index('--out'); out = argv[i + 1]; del argv[i:i + 2]
    T = json.load(open(os.path.join(HERE, 'cues.json')))
    for n in argv or list(T):
        c = T[n]; st = {}
        for k, fn in c['files'].items():
            y = decode(os.path.join(HERE, fn)); N = c['samples']; s0 = c['start']
            if c['loop']:   # seam: compare the jump at the loop point with ordinary sample steps, and the pre-roll with the loop end
                a, b = y[:, s0 - 1], y[:, s0]; e = y[:, s0 + N - 1]
                jump = float(np.max(np.abs(b - e))); typ = float(np.percentile(np.abs(np.diff(y[:, s0:s0 + N])), 99))
                d = y[:, s0 + N:s0 + N + 4800] - y[:, s0:s0 + 4800]; w = y[:, s0:s0 + 4800]
                print(f'{n}/{k}: loop seam step {jump:.5f} (same step inside the wrapped audio {float(np.max(np.abs(b - a))):.5f}, 99th pct {typ:.5f}); repeat error {10 * np.log10(np.mean(d ** 2) / np.mean(w ** 2)):.1f} dB')
            st[k] = y[:, s0:s0 + N]
        full = sum(st.values()); I, tp, lra = ebur(full)
        size = sum(os.path.getsize(os.path.join(HERE, f)) for f in c['files'].values())
        cf, lv = Cue.bands(full); tg = np.interp(np.log(cf), *np.array([(np.log(a), b) for a, b in Cue.TARGET]).T); w = (cf > 35) & (cf < 14000); lv = lv - np.median((lv - tg)[w])
        on = onsets(full); dur = full.shape[1] / SR; ch = chroma(full); bar = 240 / c['bpm']
        print(f'{n}: {dur:.1f} s  {size / 1e6:.2f} MB  I {I} LUFS  TP {tp} dBTP  LRA {lra}  crest {20 * np.log10(np.abs(full).max() / np.sqrt(np.mean(full ** 2))):.1f} dB  onsets {len(on) / dur:.1f}/s  worst band dev {np.max(np.abs((lv - tg)[w])):.1f} dB at {cf[w][np.argmax(np.abs((lv - tg)[w]))]:.0f} Hz')
        if len(st) > 1: print('   calm:', ebur(st['base'])[:2], ' stereo corr', round(float(np.corrcoef(full)[0, 1]), 2))
        w0 = os.path.join(HERE, 'work', f'{n}_full.wav')
        if os.path.exists(w0): print('   codec: band level error median %.1f dB, 95th pct %.1f dB' % codec_error(sf.read(w0, dtype='float32')[0].T, full))
        print('   chroma', ' '.join(f'{NOTE[i]}{ch[i]:.2f}' for i in np.argsort(-ch)))
        sec = c['sections'] + [dict(name='', bar=c['bars'])] if c['bars'] else []
        for a, b in zip(sec, sec[1:]):
            i, j = int(a['bar'] * bar * SR), int(b['bar'] * bar * SR); o = ((on * SR >= i) & (on * SR < j)).sum() / max(.1, (j - i) / SR)
            print(f"   {a['name']:<10} bars {a['bar']:>2}-{b['bar']:<2}  full {dsp.lufs(full[:, i:j], False):6.1f}" + (f"  calm {dsp.lufs(st['base'][:, i:j], False):6.1f}" if len(st) > 1 else '') + f'  onsets {o:.1f}/s')
        fig, ax = plt.subplots(4, 1, figsize=(16, 13), gridspec_kw=dict(height_ratios=[1.2, .9, 2.6, 1.3]))
        t = np.arange(0, full.shape[1], 480); env = np.abs(full).max(0)[:len(t) * 480]
        pk = np.maximum.reduceat(env, t)
        ax[0].fill_between(t / SR, -pk, pk, color='#3a7', lw=0); ax[0].set_title(f'{n}  {c["title"]}  {c["bpm"]} BPM  {c["key"]}  I {I} LUFS  TP {tp}'); ax[0].set_xlim(0, dur)
        for k, y in [('full', full)] + ([('calm', st['base'])] if len(st) > 1 else []): b = dsp.loud_blocks(y, 1.5, .25, False); ax[1].plot(np.arange(len(b)) * .25 + .75, b, label=k)
        ax[1].set_ylim(-45, -8); ax[1].set_xlim(0, dur); ax[1].legend(); ax[1].grid(alpha=.3)
        f, tt, S = signal.stft(full.mean(0), SR, nperseg=4096, noverlap=2048); fb = np.geomspace(30, 20000, 260); ii = np.clip(np.searchsorted(f, fb), 0, len(f) - 1)
        ax[2].pcolormesh(tt, fb, 20 * np.log10(np.abs(S[ii]) * np.sqrt(fb / 1000)[:, None] + 1e-7), vmin=-95, vmax=-35, cmap='magma'); ax[2].set_yscale('log'); ax[2].set_xlim(0, dur)
        for a in sec[:-1]:
            for q in ax[:3]: q.axvline(a['bar'] * bar, color='w' if q is ax[2] else 'k', lw=.8, alpha=.6)
            ax[0].text(a['bar'] * bar, .9 * max(.05, pk.max()), a['name'], fontsize=8)
        ax[3].semilogx(cf, lv, 'o-', label='cue'); ax[3].semilogx(cf, tg, 'k--', label='reference'); ax[3].legend(); ax[3].grid(alpha=.3)
        plt.tight_layout(); os.makedirs(out, exist_ok=True); plt.savefig(f'{out}/{n}.png', dpi=60); plt.close()


main()
