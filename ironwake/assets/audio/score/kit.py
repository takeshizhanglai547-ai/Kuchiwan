"""PIER SEVEN - the foundry percussion kit (custom synthesis) and reusable drum / fx writing."""
import numpy as np
import dsp
import engine
from dsp import SR
from theory import grid, roll

_K = {}


def shots(name):
    if engine.DRY: return []
    if name not in _K:
        r = np.random.default_rng(sum(ord(c) * (i + 3) for i, c in enumerate(name)))
        _K[name] = {
            'kick': lambda: [dsp.kick(r, 47, 1.0) for _ in range(3)],
            'kick_low': lambda: [dsp.kick(r, 41, .7, .8, .2, 1.8) for _ in range(3)],
            'heart': lambda: [dsp.kick(r, 44, .35, .5, .04, 1.3) for _ in range(3)],
            'boom': lambda: [dsp.boom(r)],
            'war': lambda: [dsp.drumhit(r, f, 1.1, .6) for f in (64, 66, 63, 67)],
            'tom_hi': lambda: [dsp.drumhit(r, f, .6, .6) for f in (118, 121, 116)],
            'tom_mid': lambda: [dsp.drumhit(r, f, .7, .6) for f in (94, 96, 92)],
            'tom_lo': lambda: [dsp.drumhit(r, f, .8, .6) for f in (74, 75, 72)],
            'snare': lambda: [dsp.snare(r, 180 + 6 * i) for i in range(4)],
            'snare_big': lambda: [dsp.snare(r, 150 + 4 * i, .7, .55, 1.1) for i in range(3)],
            'ghost': lambda: [dsp.snare(r, 215 + 5 * i, .16, .15, 1) for i in range(4)],
            'hat': lambda: [dsp.hat(r, .05) for _ in range(6)],
            'hat_open': lambda: [dsp.hat(r, op=True) for _ in range(3)],
            'tick': lambda: [dsp.metal(r, f, .12, .06, .3, .8) for f in (2100, 2450, 2250, 2700)],
            'anvil': lambda: [dsp.metal(r, f, 1.6, 1.0, .5, .5) for f in (587, 622, 575)],
            'pipe': lambda: [dsp.metal(r, f, 1.8, 1.4, .9, .3) for f in (147, 156, 220)],
            'plate': lambda: [dsp.metal(r, f, 2.4, 1.8, .7, .5) for f in (98, 104, 110)],
            'chain': lambda: [dsp.chain(r) for _ in range(4)],
            'hiss': lambda: [dsp.hiss(r) for _ in range(3)],
            'crash': lambda: [dsp.crash(r) for _ in range(2)],
            'impact': lambda: [dsp.impact(r)],
        }[name]()
    return _K[name]


def fill(at, kind=0):
    """One-bar tom fill on beats 3-4 (or the whole bar): dict instrument -> [(beat, vel)]."""
    F = [
        {'tom_hi': '........ xx......', 'tom_mid': '........ ..Xx....', 'tom_lo': '........ ....XxXx'},
        {'tom_hi': 'X..x.... ........', 'tom_mid': '....X..x ........', 'tom_lo': '........ X.xXx.XX'},
        {'tom_hi': 'XxX..... X.......', 'tom_mid': '...XxX.. ..X.....', 'tom_lo': '......Xx ....XXXX'},
    ][kind % 3]
    return {k: grid(v, at) for k, v in F.items()}


class Kit:
    """Collects hits per instrument across the sections, then mixes each instrument once."""
    # instrument: (level, pan, spread, hall send, hpf, group, gm drum note)
    MIX = {
        'kick': (-17.5, 0, 0, .02, 30, 36), 'kick_low': (-17, 0, 0, .06, 28, 35), 'heart': (-20, 0, 0, .08, 28, 35), 'boom': (-20, 0, 0, .1, 22, 35),
        'war': (-18, 0, .35, .3, 35, 41), 'tom_hi': (-22, .35, .1, .28, 60, 50), 'tom_mid': (-21.5, 0, .1, .28, 50, 47), 'tom_lo': (-20.5, -.35, .1, .28, 40, 43),
        'snare': (-20, .04, .03, .2, 90, 38), 'snare_big': (-19, 0, .03, .38, 80, 40), 'ghost': (-29, .1, .1, .15, 150, 38),
        'hat': (-31, .3, .1, .04, 4000, 42), 'hat_open': (-31, -.3, .1, .08, 4000, 46), 'tick': (-31, 0, .7, .15, 900, 75),
        'anvil': (-28, -.35, .2, .4, 350, 56), 'pipe': (-26, .4, .3, .4, 90, 56), 'plate': (-24, 0, .4, .4, 60, 56),
        'chain': (-32, 0, .7, .3, 700, 54), 'hiss': (-33, 0, .6, .25, 500, 70), 'crash': (-25, 0, .25, .3, 300, 49), 'impact': (-18.5, 0, 0, .3, 24, 57),
    }

    def __init__(s, cue): s.c = cue; s.h = {}

    def add(s, stem='add', **pats):
        """add(kick=[(beat, vel)...], ...)"""
        for k, v in pats.items(): s.h.setdefault((stem, k), []).extend(v)
        return s

    def bars(s, a, n, stem='add', vel=1.0, **pats):
        """Repeat grid strings (any whole number of bars long) from bar a for n bars."""
        for k, p in pats.items():
            ln = len(p.replace(' ', '').replace('|', '')) // 16
            h = [x for x in grid(p, a * 4, rep=max(1, -(-n // ln)), vel=vel) if x[0] < (a + n) * 4 - 1e-6]
            s.h.setdefault((stem, k), []).extend(h)
        return s

    def fill(s, bar, kind=0, stem='add', clear=True):
        f = fill(bar * 4, kind)
        first = min(x[0] for v in f.values() for x in v)
        if clear:
            for (st, k), v in s.h.items():
                if st == stem and k in ('snare', 'snare_big', 'ghost', 'hat', 'hat_open', 'kick'): v[:] = [x for x in v if not (first - 1e-6 <= x[0] < bar * 4 + 4 - 1e-6 and k != 'kick')]
        return s.add(stem, **f)

    def kicks(s): return sorted(x for (st, k), v in s.h.items() if k in ('kick', 'kick_low') for x in v)

    def render(s, trim=None, **auto):
        for (st, k), v in s.h.items():
            lv, pan, sp, hall, hpf, gm = s.MIX[k]
            s.c.hits(f'{k}_{st}' if st == 'base' else k, shots(k), sorted(set(v)), lv + (trim or {}).get(k, 0) - (0 if st == 'add' else 3), pan, sp, stem=st, hall=hall, hpf=hpf, gm=gm)


def transitions(c, spec, stem='add', lvl=-24, name='trans'):
    """Risers into, impacts / reverse cymbals on section lines. spec: [(bar, riser_bars, impact 0..1)]."""
    if engine.DRY: return
    x = c.buf(); r = np.random.default_rng(c.seed + 5); cr = shots('crash')[0][:, :int(1.4 * SR)][:, ::-1] * np.linspace(0, 1, int(1.4 * SR)) ** 1.5
    y = c.buf()
    for bar, rb, im in spec:
        if rb:
            d = rb * 4 * c.spb; ri = dsp.riser(r, d, c.key[0] + 48)
            for b in c.places(bar * 4):
                dsp.place(x, ri, b * c.spb - d, .8, 0, c.loop); dsp.place(x, cr.astype('f4'), b * c.spb - 1.4, .5, 0, c.loop)
        if im: c.put(y, shots('impact')[0], bar * 4, im); c.put(y, shots('crash')[1], bar * 4, im * .4)
    c.fx(name + '_riser', x, lvl, stem=stem, hall=.25, hpf=120, lpf=13000)
    if np.any(y): c.fx(name + '_impact', y, lvl + 4, stem=stem, hall=.3, hpf=24)


def texture(c, stem='base', lvl=-34, root=None, rate=5, curve=None, name='foundry'):
    """Granular foundry floor + bowed plates tuned to the key."""
    if engine.DRY: return
    r = np.random.default_rng(c.seed + 9)
    src = shots('pipe') + shots('plate') + shots('chain') + shots('hiss')
    cv = dsp.slow(r, 256, c.N, .05, 1) if curve is None else c.beat_curve(curve, 256)
    g = dsp.grains(r, c.N, src, rate, c.spb, cv, c.loop)
    c.fx(name + '_grains', g, lvl, stem=stem, hall=.5, hpf=200, lpf=9000)
    f0 = float(dsp.hz((root if root is not None else c.key[0]) + 36))
    b = dsp.bowed_metal(r, c.N, [(f0, 1), (f0 * 2.003, .6), (f0 * 2.997, .45), (f0 * 4.02, .25), (f0 * 5.99, .16), (f0 * 8.05, .09)], loop=c.loop)
    c.fx(name + '_bowed', b, lvl - 1, stem=stem, hall=.5, hpf=60, auto=None)
