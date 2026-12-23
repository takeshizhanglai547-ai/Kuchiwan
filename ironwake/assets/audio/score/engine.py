"""PIER SEVEN - cue renderer: lines -> bus processing -> stems -> master -> loop file.

A combat cue has three additive STEMS of the same length: base (the calm version), add (drums, bass, driving strings)
and lead (themes, brass, choir). full = base + add + lead is what the master is tuned on; the limiter gain is shared, so
the sum in the game is the mastered mix. A cue is COMPOSED section after section and then ARRANGED (Cue.arrange): the
performance order puts the theme early and the lift within reach, without touching a note of the composition."""
import json
import os
import subprocess
import numpy as np
from scipy import signal
import dsp
from dsp import SR, F, db
import sampler
import players
import theory

import sys
DRY = '--check' in sys.argv   # note data only, no audio
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, 'work')


def _p(sf, bank, prog, **k): return dict(sf=sf, bank=bank, prog=prog, **k)


# Orchestral patches: several presets / soundfonts per section, detuned and spread in time and space.
PATCH = {
    'basses_spic': [_p('M', 50, 48, pan=.35, vel=1), _p('F', 0, 43, pan=.2, cents=-6, delay=.004, gain=.6), _p('M', 50, 45, pan=.4, gain=.5)],
    'celli_spic': [_p('M', 40, 48, pan=.25), _p('F', 0, 42, pan=.1, cents=5, delay=.006, gain=.5), _p('M', 40, 45, pan=.3, gain=.45), _p('F', 0, 48, pan=.4, cents=-7, delay=.003, gain=.5)],
    'violas_spic': [_p('M', 30, 48, pan=.1), _p('F', 0, 48, pan=-.05, cents=7, delay=.005, gain=.6), _p('M', 30, 45, pan=.15, gain=.4)],
    'violins_spic': [_p('M', 20, 48, pan=-.5), _p('M', 25, 48, pan=-.15, cents=6, delay=.006), _p('F', 0, 48, pan=-.35, cents=-6, delay=.003, gain=.6), _p('M', 20, 45, pan=-.4, gain=.35)],
    'basses': [_p('M', 51, 49, pan=.35, expr=True), _p('F', 0, 49, pan=.2, cents=-5, delay=-.02, gain=.6), _p('F', 0, 43, pan=.3, cents=4, gain=.35)],
    'celli': [_p('M', 41, 49, pan=.3, expr=True, delay=-.03), _p('M', 41, 48, pan=.15, cents=6, expr=True, gain=.7), _p('F', 0, 48, pan=.4, cents=-7, delay=-.01, gain=.6)],
    'violas': [_p('M', 31, 49, pan=.12, expr=True, delay=-.03), _p('F', 0, 48, pan=0, cents=7, gain=.6), _p('F', 0, 41, pan=.1, cents=-4, gain=.3, vib=.2)],
    'violins': [_p('M', 21, 49, pan=-.5, expr=True, delay=-.03), _p('M', 26, 48, pan=-.12, cents=7, expr=True), _p('F', 0, 48, pan=-.4, cents=-7, delay=.008, gain=.7), _p('F', 0, 40, pan=-.3, cents=3, gain=.25, vib=.25)],
    'strings': [_p('M', 17, 49, pan=-.3, expr=True, delay=-.03), _p('M', 17, 48, pan=.3, cents=6, expr=True), _p('F', 0, 49, pan=.1, cents=-6, delay=-.03), _p('F', 0, 48, pan=-.1, cents=9, gain=.5)],
    'trem_hi': [_p('M', 21, 44, pan=-.45, expr=True), _p('M', 26, 44, pan=.1, cents=6, expr=True), _p('F', 0, 44, pan=.4, cents=-6, delay=.01)],
    'trem_lo': [_p('M', 41, 44, pan=.3, expr=True), _p('M', 51, 44, pan=.1, expr=True, gain=.7), _p('F', 0, 44, pan=-.2, cents=-6, delay=.01)],
    'horns': [_p('M', 17, 60, pan=-.35, expr=True, delay=-.02), _p('F', 0, 60, pan=-.15, cents=6, delay=.006, gain=.9), _p('M', 17, 60, pan=.05, cents=-9, expr=True, delay=.012, gain=.8), _p('F', 0, 57, pan=-.25, cents=-4, delay=.01, gain=.3)],
    'bones': [_p('M', 17, 57, pan=.4, expr=True, delay=-.01), _p('F', 0, 57, pan=.2, cents=6, delay=.006), _p('M', 17, 57, pan=.0, cents=-8, expr=True, delay=.014, gain=.8), _p('F', 0, 61, pan=.3, cents=3, gain=.35)],
    'tuba': [_p('M', 17, 58, pan=.15, expr=True), _p('F', 0, 58, pan=0, cents=5, delay=.008), _p('M', 17, 57, pan=.25, cents=-5, expr=True, gain=.6)],
    'trumpets': [_p('M', 17, 56, pan=.25, expr=True), _p('F', 0, 56, pan=.45, cents=6, delay=.007, gain=.8), _p('F', 0, 61, pan=.1, cents=-6, delay=.004, gain=.5)],
    'stabs': [_p('M', 0, 61, pan=-.2), _p('F', 0, 61, pan=.2, cents=5, delay=.004), _p('M', 0, 57, pan=.4, cents=-6), _p('F', 0, 60, pan=-.4, cents=4, delay=.006, gain=.7), _p('F', 0, 30, pan=0, gain=.06)],
    'choir': [_p('M', 17, 52, pan=-.4, expr=True, delay=-.04), _p('F', 0, 52, pan=.4, cents=8, delay=-.02), _p('M', 17, 53, pan=0, cents=-6, expr=True, gain=.5)],
    'timp': [_p('M', 0, 47, pan=-.1), _p('F', 0, 47, pan=.1, delay=.004, gain=.7)],
    'piano': [_p('M', 0, 0, pan=-.1), _p('F', 0, 0, pan=.15, cents=5, delay=.005, gain=.6)],
    'glass': [_p('F', 0, 92, pan=-.3, delay=-.05), _p('M', 0, 11, pan=.3, gain=.5), _p('M', 0, 14, pan=.1, gain=.15)],
    'harp': [_p('M', 0, 46, pan=-.3), _p('F', 0, 46, pan=.1, cents=4, delay=.006, gain=.7)],
    'taiko': [_p('M', 0, 116, pan=-.35), _p('F', 0, 116, pan=.35, delay=.007, cents=-20), _p('M', 8, 116, pan=0, delay=.003, gain=.8)],
    'clarinet': [_p('M', 17, 71, pan=.1, expr=True), _p('F', 0, 71, pan=.2, cents=4, gain=.4)],
    'bassoon': [_p('M', 17, 70, pan=.2, expr=True), _p('F', 0, 70, pan=.1, cents=-4, gain=.5)],
    'orch_perc': [_p('M', 128, 48), _p('F', 128, 48, delay=.004, gain=.7)],
    'march_sn': [_p('M', 128, 56, pan=-.15), _p('F', 128, 48, pan=.15, gain=.6)],
}
# Recorded players (players.py) per section: what the listener actually hears; the soundfonts above are the body behind them.
# 'mix' = their level over the soundfont layer (dB). lo / hi = the notes a desk plays.
def _v(name, **k): return dict(name=name, **k)


PLAYERS = {
    'basses_spic': (2, [_v('spic', pan=.35), _v('spic', shift=2, pan=.15, cents=-6, delay=.006, gain=.7)]),
    'celli_spic': (4, [_v('spic', pan=.3), _v('spic', shift=2, pan=.08, cents=5, delay=.007, gain=.8)]),
    'violas_spic': (4, [_v('spic', shift=1, pan=.1), _v('spic', shift=3, pan=-.15, cents=7, delay=.006, gain=.8)]),
    'violins_spic': (0, [_v('spic', pan=-.4, hi=79), _v('spic', shift=2, pan=-.1, cents=6, delay=.006, gain=.7, hi=79)]),
    'basses': (3, [_v('basses', pan=.3, width=1.0), _v('celli', pan=.35, cents=-5, gain=.45, lo=36)]),
    'celli': (4, [_v('celli', pan=.25), _v('celli', shift=2, pan=.05, cents=6, delay=.012, gain=.7)]),
    'violas': (4, [_v('violas', pan=.12), _v('celli', shift=1, pan=0, cents=-5, delay=.01, gain=.6, hi=76)]),
    'violins': (4, [_v('violins', pan=-.35), _v('violins', shift=2, pan=.02, cents=6, delay=.013, gain=.75)]),
    'strings': (3, [_v('violins', pan=-.3, lo=60), _v('violas', pan=.1, lo=52, hi=72), _v('celli', pan=.3, hi=63)]),
    'horns': (4, [_v('horn', pan=-.3, delay=-.015), _v('horn', shift=2, pan=-.05, cents=6, delay=.004, gain=.85), _v('horn', shift=4, pan=.12, cents=-7, delay=.012, gain=.6)]),
    'bones': (4, [_v('bone', pan=.3, delay=-.01), _v('bone', shift=2, pan=.08, cents=-6, delay=.008, gain=.85)]),
    'tuba': (4, [_v('tuba', pan=.12, delay=-.01), _v('bone', pan=.25, cents=4, gain=.6, delay=.005)]),
    'trumpets': (3, [_v('trumpet', pan=.2, delay=-.01), _v('trumpet', shift=1, pan=.42, cents=6, delay=.006, gain=.8)]),
    'timp': (5, [_v('timp', pan=-.05)]), 'taiko': (0, [_v('bdrum', pan=.05)]), 'piano': (8, [_v('piano', pan=0)]), 'harp': (8, [_v('harp', pan=-.15)]), 'bassoon': (5, [_v('bassoon', pan=.15)]),
}
GM = {'basses_spic': 43, 'celli_spic': 42, 'violas_spic': 41, 'violins_spic': 40, 'basses': 43, 'celli': 42, 'violas': 41, 'violins': 40, 'strings': 48, 'trem_hi': 44, 'trem_lo': 44, 'horns': 60, 'bones': 57,
      'tuba': 58, 'trumpets': 56, 'stabs': 61, 'choir': 52, 'timp': 47, 'piano': 0, 'glass': 92, 'harp': 46, 'taiko': 116, 'clarinet': 71, 'bassoon': 70}

SYN = {
    # distorted reese / drive bass
    'bass_drive': dict(uni=3, det=16, spread=.35, saw=.8, sq=.25, sub=.7, cut=240, envo=2.4, fd=.13, fs=.12, res=.35, drv=1.6, a=.002, d=.3, s=.75, r=.03, key=.3),
    'bass_pulse': dict(uni=2, det=8, spread=.2, saw=.7, sq=.4, sub=.8, cut=170, envo=2.2, fd=.1, fs=.05, res=.45, drv=.6, a=.002, d=.16, s=.4, r=.04),
    'bass_sus': dict(uni=5, det=20, spread=.5, saw=1, sub=.9, cut=210, envo=1.2, fa=.12, fd=1.2, fs=.6, res=.2, drv=1.2, a=.03, d=1, s=.9, r=.2, key=.2),
    'seq': dict(uni=2, det=9, spread=.6, saw=.7, sq=.5, cut=420, envo=2.6, fd=.09, fs=.05, res=.62, drv=.5, a=.001, d=.12, s=.25, r=.05, key=.4),
    'seq_soft': dict(uni=2, det=7, spread=.7, saw=.4, sq=.5, sub=.25, cut=380, envo=1.7, fd=.12, fs=.02, res=.4, a=.003, d=.16, s=.1, r=.14, key=.4),
    'pad': dict(uni=6, det=22, spread=1, saw=1, cut=620, envo=.8, fa=.7, fd=2.5, fs=.7, res=.15, a=.45, d=2, s=.9, r=.6, key=.3),
    'super': dict(uni=7, det=26, spread=1, saw=1, cut=1500, envo=1.4, fa=.02, fd=.6, fs=.5, res=.15, drv=.3, a=.01, d=.5, s=.85, r=.12, key=.35),
    'lead': dict(uni=4, det=13, spread=.5, saw=.9, sq=.3, sub=.12, cut=1300, envo=1.5, fa=.01, fd=.5, fs=.5, res=.25, drv=1.0, a=.008, d=.6, s=.85, r=.1, vib=16, vibr=5.4, glide=True),
    'cold': dict(uni=3, det=8, spread=.7, saw=.15, sq=.12, sub=.8, cut=1500, envo=.7, fa=.05, fd=1, fs=.4, res=.2, a=.05, d=1.2, s=.7, r=.5, vib=9, vibr=4.6, glide=True),
    'braam': dict(uni=7, det=30, spread=.9, saw=1, sq=.2, sub=.5, cut=170, envo=3.3, fa=.16, fd=.9, fs=.35, res=.25, drv=3.0, a=.02, d=1.4, s=.75, r=.35, key=.15),
}


class Cue:
    def __init__(s, name, bpm, bars, key, loop=True, seconds=None, seed=1, title=''):
        s.name, s.bpm, s.bars, s.key, s.loop, s.seed, s.title = name, bpm, bars, key, loop, seed, title
        s.spb = 60.0 / bpm
        s.N = int(round(bars * 4 * s.spb * SR)) if seconds is None else int(seconds * SR)
        s.beats = bars * 4
        s.H = None; s.kicks = []; s.lead = []
        s.buses = {}; s.sends = {}
        s.notes = {}; s.midi = []; s.nocheck = set(); s.sections = []
        s.rg = np.random.default_rng(seed); s.tail_s = 4.0
        s.log = {}
        s._sc = None; s._ld = None
        s.k = 0
        s.arc = None; s.track = {}   # arc: section gain ride [(beat, dB)]; track: {name: buffer} for the audibility report
        s.watch = (); s.target = -18.0
        s.map = [(0.0, float(s.beats), 0.0)]                 # performance: [(from beat, to beat, starts at)]
        s.split = False                                       # combat cues: melodic lines go to a stem of their own
        s.trim = {}                                           # per-act mix: {line or group: dB}
        s.tilt = {}                                           # per-act tone: {Hz: dB} on top of TARGET
        s.hall = (1.0, (3.4, 2.5, 1.0))                       # per-act room: send level, decay per band (s)

    # ---- performance order
    def arrange(s, *order):
        """order: section names, or (name, bars) for only the first bars of one. Call right after the section table."""
        src = {}
        for i, (n, b) in enumerate(s.sections): src[n] = (b, s.sections[i + 1][1] if i + 1 < len(s.sections) else s.beats)
        s.map, new, at = [], [], 0.0
        for o in order:
            n, k = o if isinstance(o, tuple) else (o, None)
            a, b = src[n]; b = a + k * 4 if k else b
            s.map.append((float(a), float(b), at)); new.append((n, at)); at += b - a
        s.sections = new; s.bars = int(round(at / 4)); s.N = int(round(at * s.spb * SR))

    def places(s, beat):
        """Performance time(s) of a composition beat (the end of the piece is the end of the loop)."""
        r = [x + beat - a for a, b, x in s.map if a - 1e-6 <= beat < b - 1e-6]
        return r or ([s.N / SR / s.spb] if beat >= s.beats - 1e-6 else [])

    def perf(s, ev):
        """Notes or hits (beat first) in performance time."""
        if len(s.map) == 1 and s.map[0] == (0.0, float(s.beats), 0.0): return ev
        out = []
        for e in ev:
            for a, b, x in s.map:
                if a - 1e-6 <= e[0] < b - 1e-6:
                    d = (min(e[1], b - e[0] + .5),) if len(e) == 4 else (e[1],)     # a held note ends with its section
                    out.append((x + e[0] - a, *d, *e[2:]))
        return sorted(out)

    # ---- control signals
    def beat_curve(s, pts, n=2048):
        """Piecewise linear [(beat, value)] -> n points over the cue."""
        x, y = zip(*sorted(pts, key=lambda p: p[0])); t = np.arange(n) / n * (s.N / SR / s.spb); q = t.copy()
        for a, b, at in s.map: k = (t >= at - 1e-9) & (t < at + b - a); q[k] = a + t[k] - at
        return np.interp(q, x, y)

    def full(s, c): return np.interp(np.arange(s.N), np.linspace(0, s.N, len(c), endpoint=False), c).astype(F)

    def sidechain(s):
        if s._sc is None:
            g = np.zeros(s.N, F); n = int(min(.5, s.spb) * 1.1 * SR); t = np.arange(n) / SR
            sh = np.minimum(1, t / .004) * np.exp(-np.maximum(0, t - .03) / (s.spb * .2)); sh[-200:] *= np.linspace(1, 0, 200)
            for b, v in s.perf(s.kicks):
                i = int(b * s.spb * SR); w = sh[:max(0, s.N - i)] * min(1, v * 1.05)
                g[i:i + len(w)] = np.maximum(g[i:i + len(w)], w)
            s._sc = g
        return s._sc

    def leadact(s):
        if s._ld is None:
            g = np.zeros(s.N, F)
            for t, d, p, v in s.perf(s.lead): g[int(t * s.spb * SR):int((t + d) * s.spb * SR)] = 1
            k = np.hanning(int(.25 * SR)); k /= k.sum()
            s._ld = np.clip(signal.fftconvolve(np.concatenate([g[-len(k):], g, g[:len(k)]]), k, 'same')[len(k):-len(k)], 0, 1).astype(F)
        return s._ld

    # ---- mixing
    def mix(s, name, x, lvl, stem='add', group='orch', hall=.2, hpf=30, lpf=None, eq=(), width=1.0, pan=0.0, auto=None, duck=0.0, lduck=0.0, sat=0.0, cmp=None):
        """Place a rendered line: tone -> level (active LUFS) -> automation -> duck -> bus + hall send."""
        lo = s.loop
        if hpf: x = dsp.hp(x, hpf, 2, lo)
        if lpf: x = dsp.lp(x, lpf, 2, lo)
        if eq: x = dsp.eq(x, eq, lo)
        if sat: x = dsp.drive(x / (np.max(np.abs(x)) + 1e-9), sat)
        if cmp:
            x = x * db(-18 - max(-60, dsp.lufs(x, lo))); x = dsp.comp(x, *cmp, loop=lo)
        if width != 1.0:
            m = (x[0] + x[1]) * .5; d = (x[0] - x[1]) * .5 * width; x = np.stack([m + d, m - d])
        if pan: x = x * np.array([[min(1, 1 - pan)], [min(1, 1 + pan)]], F)
        l0 = dsp.lufs(x, lo)
        lvl += s.trim.get(group, 0) + s.trim.get(name, 0); hall *= s.hall[0]
        if s.split and stem == 'add' and (name.startswith('lead') or (group == 'orch' and name not in s.drive)): stem = 'lead'
        x = x * db(lvl - l0)
        if auto is not None: x = x * db(s.full(s.beat_curve(auto)))
        if duck: x = x * db(-duck * s.sidechain())
        if lduck: x = x * db(-lduck * s.leadact())
        x = x.astype(F)
        s.buses.setdefault((stem, group), np.zeros((2, s.N), F)); s.buses[(stem, group)] += x
        s.sends.setdefault(stem, np.zeros((2, s.N), F)); s.sends[stem] += x * hall
        if name in s.watch: s.track[name] = x.copy()
        s.log[name] = dict(stem=stem, group=group, lufs=round(lvl, 1), raw=round(l0, 1))

    drive = ()      # orchestral lines that belong to the rhythm (filled by orch: every spiccato patch)

    def _reg(s, name, notes, prog, check=True, dyn=None):
        """dyn: phrase dynamics f(beat) -> 0..1, written into the MIDI velocities (the audio has them as expression)."""
        nt = s.perf(notes)
        if dyn is not None: nt = [(t, d, p, float(np.clip(.35 + .65 * dyn(t + min(d, 2) * .5), .1, 1)) * (.8 + .2 * v)) for t, d, p, v in nt]
        s.notes[name] = notes; s.midi.append((name, prog, nt))
        if not check: s.nocheck.add(name)

    def orch(s, name, patch, notes, lvl, cc='auto', check=True, legato=0.0, gate=.95, human=.007, **mx):
        """Sampled orchestral line. cc: 'auto' = phrase dynamics from velocities, None = velocity only, or [(beat, 0..1)]."""
        if not notes: return
        f = None
        if cc is not None and not isinstance(cc, str): c = s.beat_curve(cc); TB = s.N / SR / s.spb; f = lambda t: np.interp(t, np.linspace(0, TB, len(c)), c)
        s._reg(name, notes, GM.get(patch, 48), check, f); s.k += 1
        if patch.endswith('_spic'): s.drive += (name,)
        if DRY: return
        notes = s.perf(notes)
        if isinstance(cc, str): f = s.phrase(notes)
        s.mix(name, s.section(patch, notes, f, s.seed * 97 + s.k, gate=gate, legato=legato, human=human), lvl, **mx)

    def section(s, patch, notes, f=None, seed=1, **k):
        """Soundfont body + recorded players of one section (choir: soundfont body + an ensemble of modelled singers)."""
        x = sampler.render(notes, PATCH[patch], s.spb, s.N, s.loop, f, seed=seed, **k) if patch in PATCH else None
        if patch == 'choir':
            y = dsp.choir(notes, s.spb, s.N, s.loop, f, seed)
            return x * db(-5) + y * db(dsp.lufs(x, s.loop) - dsp.lufs(y, s.loop) + 1.5)
        if patch not in PLAYERS: return x
        lv, desks = PLAYERS[patch]; y = np.zeros((2, s.N), F); k.pop('human', None)
        for i, d in enumerate(desks):
            d = dict(d); lo, hi = d.pop('lo', 0), d.pop('hi', 127)
            nt = [n for n in notes if lo <= n[2] <= hi]
            if nt: y += players.render(nt, spb=s.spb, N=s.N, loop=s.loop, cc=f, seed=seed * 7 + i, **{**k, **d})
        if x is None: return y
        l = dsp.lufs(y, s.loop)
        return x + y * db(dsp.lufs(x, s.loop) + lv - l) if l > -90 else x

    def phrase(s, notes):
        """Breathing dynamics: velocity target with a small swell inside every note, smoothed."""
        TB = s.N / SR / s.spb; n = int(TB * 24); y = np.zeros(n)
        for t, d, p, v in notes:
            i, j = int(t * 24), max(int(t * 24) + 1, int((t + d) * 24)); u = np.linspace(0, 1, j - i)
            w = v * (.86 + .16 * np.sin(np.pi * np.minimum(1, u * 1.15) ** .8)) if d >= 1 else np.full(j - i, v)
            m = min(j, n) - i
            if m > 0: y[i:i + m] = np.maximum(y[i:i + m], w[:m])
        k = np.hanning(9); k /= k.sum(); y = np.convolve(np.concatenate([y[-9:], y, y[:9]]), k, 'same')[9:-9]
        return lambda t: np.interp(t, np.arange(n) / 24, y)

    def synth(s, name, patch, notes, lvl, check=True, curve=None, prog=81, over=None, **mx):
        if not notes: return
        s._reg(name, notes, prog, check); s.k += 1
        if DRY: return
        P = dict(SYN[patch]); P.update(over or {})
        x = dsp.poly(s.perf(notes), s.spb, s.N, s.loop, curve=None if curve is None else 2.0 ** s.beat_curve(curve), seed=s.seed * 31 + s.k, **P)
        s.mix(name, x, lvl, group=mx.pop('group', 'synth'), **mx)

    def chugs(s, name, notes, lvl, gain=22, **mx):
        if not notes: return
        s._reg(name, notes, 30); s.k += 1
        if DRY: return
        s.mix(name, dsp.chug(s.perf(notes), s.spb, s.N, s.loop, gain, seed=s.seed * 13 + s.k), lvl, group=mx.pop('group', 'gtr'), **mx)

    def hits(s, name, shots, hits, lvl, pan=0.0, spread=0.0, human=.0025, gm=None, **mx):
        """One-shot percussion: hits [(beat, vel)], round-robin variants, velocity drives level."""
        hits = accent(s.perf(hits), name, s.seed)
        if not hits or DRY: return
        x = np.zeros((2, s.N), F); rg = np.random.default_rng(s.seed * 7 + len(s.log)); last = -1
        for b, v in sorted(hits):
            k = int(rg.integers(len(shots)))
            if k == last and len(shots) > 1: k = (k + 1) % len(shots)
            last = k
            dsp.place(x, shots[k], b * s.spb + abs(rg.normal(0, human)), (v ** 1.4) * rg.uniform(.92, 1.05), pan + rg.uniform(-spread, spread), s.loop)
        if gm: s.midi.append((name, 'drum', [(b, .2, gm, v) for b, v in hits]))
        s.mix(name, x, lvl, group=mx.pop('group', 'drums'), **mx)

    def drums(s, name, patch, hits, pitch, lvl, **mx):
        """Sampled percussion from the soundfonts: pitch int or list (cycled)."""
        ps = pitch if isinstance(pitch, (list, tuple)) else [pitch]
        nt = [(b, .45, ps[i % len(ps)], v) for i, (b, v) in enumerate(accent(s.perf(hits), name, s.seed))]
        if not nt or DRY: return
        s.midi.append((name, 'drum' if patch in ('orch_perc', 'march_sn') else GM.get(patch, 116), nt)); s.k += 1
        x = s.section(patch, nt, None, s.seed * 53 + s.k, human=.006, gate=1.0)
        s.mix(name, x, lvl, group=mx.pop('group', 'drums'), **mx)

    def fx(s, name, x, lvl, **mx): s.mix(name, x, lvl, group=mx.pop('group', 'fx'), **mx)

    def buf(s): return np.zeros((2, s.N), F)

    def put(s, x, shot, beat, g=1.0, pan=0.0):
        for b in s.places(beat): dsp.place(x, shot, b * s.spb, g, pan, s.loop)

    # ---- master
    # long-term balance: about 3 dB less below 120 Hz and more presence than a concert mix - the sub belongs to the guns
    TARGET = [(25, -13), (40, -4.5), (63, -1.8), (100, -1.6), (160, -2), (250, -3), (400, -4.5), (630, -6), (1000, -7), (1600, -8), (2500, -9.3), (4000, -11.5), (6300, -15), (10000, -19.5), (14000, -25), (18000, -33)]

    @staticmethod
    def bands(x):
        """Third-octave long-term levels (dB)."""
        n = 1 << 15; f, P = signal.welch(x, SR, nperseg=n, axis=-1); P = P.sum(0)
        c = 1000 * 2.0 ** (np.arange(-16, 13) / 3)
        return c, np.array([10 * np.log10(P[(f >= q * 2 ** (-1 / 6)) & (f < q * 2 ** (1 / 6))].sum() + 1e-20) for q in c])

    def finish(s, target=None, eqmax=6.0, eqamt=.8, glue=True, ceil=-2.5):
        lo = s.loop; stems = {}; target = s.target if target is None else target
        ir = dsp.hall_ir(rt=s.hall[1])
        groups = {}
        s.audibility()
        for stem in ('base', 'add', 'lead'):
            tot = None
            for (st, g), x in s.buses.items():
                if st != stem: continue
                if g == 'drums':
                    x = dsp.comp(x, dsp.lufs(x, lo) + 9, 3.0, .012, .11, 8, 0, lo)   # keep the transient, hold the body
                    x = dsp.drive(x, 1.6 / (np.max(np.abs(x)) + 1e-9), mix=.5)
                elif g == 'orch': x = dsp.comp(x, dsp.lufs(x, lo) + 5, 1.7, .03, .25, 8, 0, lo)
                elif g in ('synth', 'gtr'): x = dsp.comp(x, dsp.lufs(x, lo) + 4, 2.0, .01, .12, 8, 0, lo)
                groups[(stem, g)] = x.astype(F)
                tot = x if tot is None else tot + x
            if tot is None: continue
            snd = dsp.hp(s.sends[stem], 130, 2, lo)
            wet = dsp.eq(dsp.conv(snd, ir, lo), [('high', 5500, -3, .7), ('peak', 320, -2.5, .8)], lo)
            groups[(stem, 'hall')] = wet.astype(F)
            stems[stem] = (tot + wet).astype(F)
        # mono sub
        for k in stems:
            x = stems[k]; m = (x[0] + x[1]) * .5; d = dsp.hp(((x[0] - x[1]) * .5)[None], 120, 2, lo)[0]; stems[k] = np.stack([m + d, m - d])
        mixd = sum(stems.values())
        # corrective EQ toward the reference curve, one linear-phase filter for both stems
        c, lv = s.bands(mixd); tg = np.interp(np.log(c), *np.array([(np.log(a), b) for a, b in s.TARGET]).T)
        w = (c > 35) & (c < 14000); tg = tg + (np.interp(np.log(c), np.log(sorted(s.tilt)), [s.tilt[k] for k in sorted(s.tilt)]) if s.tilt else 0); e = tg - lv; e -= np.median(e[w])
        e = np.clip(np.convolve(np.pad(e, 1, mode='edge'), [.25, .5, .25], 'valid') * eqamt, -eqmax, eqmax)
        fr = np.concatenate([[0, 20], c[c < 22000], [24000]]); gg = np.concatenate([[-20, e[0]], e[c < 22000], [e[-1]]])
        ir2 = signal.firwin2(4097, fr / 24000, db(gg)); irs = np.stack([ir2, ir2]).astype(F)
        for k in stems:
            y = dsp.conv(stems[k], irs, lo) if lo else np.stack([signal.fftconvolve(q, ir2)[2048:2048 + s.N] for q in stems[k]])
            stems[k] = np.roll(y, -2048, -1) if lo else y
        mixd = sum(stems.values())
        if glue:
            g0 = db(-18 - dsp.lufs(mixd, lo))
            for k in stems: stems[k] = dsp.multiband(stems[k] * g0, loop=lo)
            mixd = sum(stems.values())
        if s.arc:
            r = db(s.full(s.beat_curve(s.arc)))
            for k in stems: stems[k] = stems[k] * r
            mixd = mixd * r
        g = db(target - dsp.lufs(mixd, lo)); lim = dsp.limiter_gain(mixd * g, ceil, loop=lo)
        for k in stems: stems[k] = (stems[k] * g * lim).astype(F)
        mixd = sum(stems.values()); g2 = db(target - dsp.lufs(mixd, lo))
        if g2 < 1.12:
            for k in stems: stems[k] *= g2
        s.out = stems; s.groups = groups
        s.eq_applied = [(round(float(a)), round(float(b), 1)) for a, b in zip(c, e)]
        return stems

    def audibility(s):
        """For each watched line: share of its energy that sits in time-frequency cells where it is at least as loud
        as everything else together (1 = never masked)."""
        s.aud = {}
        if not s.track: return
        tot = sum(s.buses.values()).mean(0)
        for n, x in s.track.items():
            x = x.mean(0); f, t, A = signal.stft(x, SR, nperseg=4096); R = signal.stft(tot - x, SR, nperseg=4096)[2]
            k = np.ones(3) / 3; pa = np.abs(A) ** 2; pr = signal.convolve2d(np.abs(R) ** 2, k[:, None], 'same')
            w = pa / np.maximum(1, f[:, None]) ** 0.5; act = pa.sum(0) > pa.sum(0).max() * 1e-3
            s.aud[n] = round(float((w * (pa >= pr))[:, act].sum() / (w[:, act].sum() + 1e-20)), 2)

    def check(s):
        """Dissonance report on the composition (pitched lines only)."""
        return theory.consonance({k: v for k, v in s.notes.items() if k not in s.nocheck}, s.beats, s.H, tonic=s.key[0])

    # ---- files
    def save(s, kbps):
        import soundfile as sf
        os.makedirs(WORK, exist_ok=True); os.makedirs(os.path.join(HERE, 'midi'), exist_ok=True)
        full = sum(s.out.values())
        sf.write(f'{WORK}/{s.name}_full.wav', full.T, SR, 'PCM_24')
        for old in ('base', 'add', 'lead'):
            for f in __import__('glob').glob(f'{WORK}/{s.name}_stem_{old}_*.flac'): os.remove(f)
        if len(s.out) > 1: sf.write(f'{WORK}/{s.name}_calm.wav', s.out['base'].T, SR, 'PCM_24')
        g = db(-18 - dsp.lufs(sum(s.groups.values()), s.loop))
        if len(s.out) > 2: sf.write(f'{WORK}/{s.name}_drive.wav', (s.out['base'] + s.out['add']).T, SR, 'PCM_24')     # calm + rhythm, no themes
        for (st, gr), x in s.groups.items():
            sf.write(f'{WORK}/{s.name}_stem_{st}_{gr}.flac', np.clip(x * g, -1, 1).T, SR, 'PCM_24')
        rec = encode(s.name, s.out, kbps, s.loop)
        write_midi(f'{HERE}/midi/{s.name}.mid', s)
        return rec


ACCENTED = ('kick', 'kick_low', 'war', 'taiko', 'snare', 'snare_big', 'tom_hi', 'tom_mid', 'tom_lo', 'timp', 'hat', 'tick')


def accent(hits, name, seed):
    """Players, not a grid: the downbeat leads, beats follow, off-beats sit back, and no two strokes are equal."""
    hits = sorted(hits)
    if name.split('_base')[0] not in ACCENTED: return hits
    rg = np.random.default_rng(seed * 101 + len(name)); out = []
    for b, v in hits:
        q = b % 4; w = 1.0 if q < .01 or abs(q - 2) < .01 and 'snare' not in name else .95 if abs(q - round(q)) < .01 else .87 if abs(q * 2 - round(q * 2)) < .01 else .79
        if 'snare' in name: w = min(1.0, w + .05)
        out.append((b, float(np.clip(v * w * rg.uniform(.94, 1.04), .05, 1))))
    return out


PRE = 24000     # the end of the loop, repeated in front (codec convergence + sample-offset safety)
POST = 24000    # the start of the loop, repeated behind


def encode(name, stems, kbps, loop):
    """Opus files with the loop wrapped around both ends."""
    import soundfile as sf
    rec = {}
    for k, x in stems.items():
        y = np.concatenate([x[:, -PRE:], x, x[:, :POST]], -1) if loop else x
        w = f'{WORK}/{name}_{k}_enc.wav'; sf.write(w, y.T, SR, 'PCM_24')
        out = os.path.join(HERE, f'{name}_{k}.ogg' if len(stems) > 1 else f'{name}.ogg')
        subprocess.run(['opusenc', '--quiet', '--discard-comments', '--serial', '7', '--padding', '0', '--vbr', '--bitrate', str(kbps[k]), '--comp', '10', '--framesize', '20', w, out], check=True)
        os.remove(w); rec[k] = os.path.basename(out)
    return rec


def opus_decode(path):
    import tempfile
    import soundfile as sf
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-c:a', 'libopus', '-i', path, '-c:a', 'pcm_f32le', '-ar', '48000', t.name], check=True)
        return sf.read(t.name, dtype='float32')[0].T


def write_midi(path, cue):
    def vlq(n):
        b = [n & 127]; n >>= 7
        while n: b.append((n & 127) | 128); n >>= 7
        return bytes(reversed(b))
    T = 480; trk = []
    us = int(60e6 / cue.bpm)
    ev = b'\0\xff\x51\x03' + us.to_bytes(3, 'big') + b'\0\xff\x58\x04\x04\x02\x18\x08'; last = 0
    for nm, b in cue.sections:
        t = int(b * T); ev += vlq(t - last) + b'\xff\x06' + bytes([len(nm)]) + nm.encode(); last = t
    trk.append(ev)
    ch = 0
    for nm, pr, notes in cue.midi:
        c = 9 if pr == 'drum' else ch
        if pr != 'drum': ch = (ch + 1) % 16; ch += ch == 9
        n = nm.encode()[:100]; ev = b'\0\xff\x03' + bytes([len(n)]) + n
        if pr != 'drum': ev += b'\0' + bytes([0xC0 | c, pr])
        q = []
        for t, d, p, v in notes:
            a = max(0, int(round(t * T))); q.append((a, 1, p, int(np.clip(v * 127, 1, 127)))); q.append((a + max(20, int(d * T) - 4), 0, p, 0))
        last = 0
        for t, on, p, v in sorted(q): ev += vlq(t - last) + bytes([(0x90 if on else 0x80) | c, int(p) & 127, v]); last = t
        trk.append(ev)
    with open(path, 'wb') as f:
        f.write(b'MThd' + (6).to_bytes(4, 'big') + (1).to_bytes(2, 'big') + len(trk).to_bytes(2, 'big') + T.to_bytes(2, 'big'))
        for e in trk: e += b'\0\xff\x2f\0'; f.write(b'MTrk' + len(e).to_bytes(4, 'big') + e)
