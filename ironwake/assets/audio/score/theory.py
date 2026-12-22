"""PIER SEVEN - notation, harmony and pattern writing helpers + the note-data consonance check.

Notes are tuples (beat, dur, midi pitch, velocity 0..1). Beats are quarter notes."""
import itertools
import re

PC = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
QUAL = {'m': (0, 3, 7), 'M': (0, 4, 7), '5': (0, 7), 'sus4': (0, 5, 7), 'sus2': (0, 2, 7), 'm7': (0, 3, 7, 10), '7': (0, 4, 7, 10),
        'maj7': (0, 4, 7, 11), 'madd9': (0, 3, 7, 14), 'add9': (0, 4, 7, 14), 'dim': (0, 3, 6), 'dim7': (0, 3, 6, 9), 'm6': (0, 3, 7, 9), 'mb6': (0, 3, 7, 8), '7b9': (0, 4, 7, 10, 13), 'aug': (0, 4, 8)}
NAMES = 'C Db D Eb E F Gb G Ab A Bb B'.split()


def pcof(s):
    v = PC[s[0].lower()]
    for c in s[1:]: v += {'b': -1, '#': 1}[c]
    return v % 12


def pit(s):
    m = re.fullmatch(r'([a-g][b#]?)(-?\d)', s)
    v = PC[m[1][0]] + (m[1][1:] == '#') - (m[1][1:] == 'b')
    return 12 * (int(m[2]) + 1) + v


def mel(s, at=0, vel=0.8, tr=0, bpb=4, gate=1.0):
    """'d4/1.5 a4/.5! | g4/3 r/1': '!' accents, ',' softens, '~' keeps full length. Bars are length-checked."""
    out = []; t = at
    for bi, bar in enumerate(s.split('|')):
        t0 = t
        for tok in bar.split():
            m = re.fullmatch(r'(r|[a-g][b#]?-?\d)/([\d.]+)([!,]*)', tok)
            if not m: raise ValueError('bad token ' + tok)
            d = float(m[2])
            if m[1] != 'r':
                v = vel * (1.18 ** m[3].count('!')) * (0.8 ** m[3].count(','))
                out.append((t, d * gate, pit(m[1]) + tr, min(1, v)))
            t += d
        if abs((t - t0) / bpb - round((t - t0) / bpb)) > 1e-6: raise ValueError(f'bar {bi} of "{s[:40]}" has {t - t0} beats')
    return out


class Chord:
    __slots__ = ('t', 'd', 'root', 'q', 'bass', 'name')

    def __init__(self, t, d, root, q, bass, name): self.t, self.d, self.root, self.q, self.bass, self.name = t, d, root, q, bass, name

    @property
    def pcs(self): return [(self.root + i) % 12 for i in QUAL[self.q]]


class Harmony:
    """'Dm Bb | Gm | F/C Bb:1 ...' - chords share the bar equally unless ':beats' is given."""

    def __init__(self, s, tr=0, bpb=4, at=0):
        self.c = []; t = at
        for bar in s.split('|'):
            toks = bar.split()
            if not toks: continue
            fixed = [float(x.split(':')[1]) if ':' in x else None for x in toks]
            free = [f for f in fixed if f is None]
            rest = (bpb - sum(f for f in fixed if f)) / max(1, len(free))
            if not free and abs(sum(fixed) - bpb) > 1e-6: raise ValueError(bar)
            for x, f in zip(toks, fixed):
                nm = x.split(':')[0]; b = nm.split('/')
                m = re.fullmatch(r'([A-G][b#]?)(.*)', b[0])
                q = m[2] or 'M'
                r = (pcof(m[1]) + tr) % 12
                bs = (pcof(b[1]) + tr) % 12 if len(b) > 1 else r
                d = f or rest
                self.c.append(Chord(t, d, r, q, bs, NAMES[r] + ('' if q == 'M' else q))); t += d
        self.t0, self.t1 = at, t

    def at(self, b):
        for c in self.c:
            if c.t - 1e-6 <= b < c.t + c.d - 1e-6: return c
        return self.c[-1] if b >= self.t1 - 1e-6 else self.c[0]

    def __add__(self, o):
        h = Harmony('Dm'); h.c = self.c + [Chord(c.t - o.t0 + self.t1, c.d, c.root, c.q, c.bass, c.name) for c in o.c]
        h.t0 = self.t0; h.t1 = self.t1 + o.t1 - o.t0
        return h

    def cut(self, a, b):
        h = Harmony('Dm'); h.c = [c for c in self.c if a - 1e-6 <= c.t < b - 1e-6]; h.t0, h.t1 = a, b
        return h


MINOR = (0, 2, 3, 5, 7, 8, 10)


def scale(tonic, chord):
    """Natural minor on the tonic, bent to the chord (phrygian b2, borrowed tones)."""
    s = {(tonic + i) % 12 for i in MINOR}; cp = set(chord.pcs)
    for p in cp - s:
        s -= {q for q in ((p + 1) % 12, (p - 1) % 12) if q not in cp}
        s.add(p)
    return sorted(s)


def near(pc, lo):
    """Lowest pitch >= lo with this pitch class."""
    return lo + (pc - lo) % 12


def step(p, n, sc):
    while n:
        p += 1 if n > 0 else -1
        if p % 12 in sc: n -= 1 if n > 0 else -1
    return p


def degree(tok, ch, lo, tonic):
    """Pattern token -> pitch: 1 3 5 8 10 12 15 chord tones, u1/l1/u5/l5 scale neighbours, b = slash bass."""
    r = near(ch.root, lo); iv = QUAL[ch.q]
    th = iv[1] if len(iv) > 2 else 7
    fi = iv[2] if len(iv) > 2 else 7
    T = {'1': r, '3': r + th, '5': r + fi, '8': r + 12, '10': r + 12 + th, '12': r + 12 + fi, '15': r + 24, 'b': near(ch.bass, lo), 'B': near(ch.bass, lo) + 12, '-5': r + fi - 12}
    if tok in T: return T[tok]
    base = T[tok[1:]]
    return step(base, 1 if tok[0] == 'u' else -1, scale(tonic, ch))


def osti(H, pat, st=0.25, lo=38, tonic=2, a=None, b=None, vel=0.7, gate=0.8, cyc=None, acc=1.3):
    """Rolling ostinato. pat tokens: degree[!], '.' rest, '-' tie. cyc = phrase length in steps after
    which the pattern restarts (polymeter against the bar)."""
    toks = pat.split(); a = H.t0 if a is None else a; b = H.t1 if b is None else b
    out = []; n = int(round((b - a) / st))
    for i in range(n):
        k = (i % cyc if cyc else i) % len(toks); tk = toks[k]
        if tk == '.': continue
        if tk == '-':
            if out: q = out[-1]; out[-1] = (q[0], q[1] + st, q[2], q[3])
            continue
        v = vel * (acc if '!' in tk else 1) * (0.75 if ',' in tk else 1)
        t = a + i * st
        out.append((t, st * gate, degree(tk.strip('!,'), H.at(t), lo, tonic), min(1, v)))
    return out


def pads(H, lo, hi, n=4, vel=0.6, tie=True, avoid_low_third=52, a=None, b=None, drop9=False):
    """Voice-led block harmony, common tones tied. Returns list of voices (each a note list)."""
    prev = None; voices = [[] for _ in range(n)]
    for c in H.c:
        if a is not None and not (a - 1e-6 <= c.t < b - 1e-6): continue
        pcs = c.pcs[:3] if drop9 else c.pcs
        cand = [p for p in range(lo, hi + 1) if p % 12 in pcs]
        best, bs = None, 1e9
        need = min(n, len(set(pcs)))
        for v in itertools.combinations(cand, n):
            if len({p % 12 for p in v}) < need: continue
            gaps = [v[i + 1] - v[i] for i in range(n - 1)]
            s = sum(max(0, 3 - g) * 3 for g in gaps) + sum(max(0, g - 12) for g in gaps)
            s += 4 * sum(1 for p in v if p < avoid_low_third and (p - c.root) % 12 in (3, 4))
            s += 3 * sum(1 for p in v if (p - c.root) % 12 in (3, 4)) - 3
            if prev: s += sum(abs(x - y) for x, y in zip(v, prev)) + 2 * all((x - y) * (v[0] - prev[0]) > 0 for x, y in zip(v, prev))
            else: s += abs(sum(v) / n - (lo + hi) / 2) * 0.6
            if s < bs: best, bs = v, s
        for k, p in enumerate(best):
            if tie and voices[k] and voices[k][-1][2] == p and abs(voices[k][-1][0] + voices[k][-1][1] - c.t) < 1e-6:
                q = voices[k][-1]; voices[k][-1] = (q[0], q[1] + c.d, p, q[3])
            else: voices[k].append((c.t, c.d, p, vel))
        prev = best
    return voices


def flat(vs): return sorted(n for v in vs for n in v)


def rhythm(H, pat, voicing, st=0.25, a=None, b=None, vel=0.8, tonic=2):
    """Chordal hits: pat 'X..x..x-' (X accent, x hit, o soft, - hold), voicing = list of (degree, lo)."""
    a = H.t0 if a is None else a; b = H.t1 if b is None else b
    pat = pat.replace(' ', ''); out = []; cur = None
    for i in range(int(round((b - a) / st))):
        ch = pat[i % len(pat)]; t = a + i * st
        if ch == '-' and cur: cur[1] += st
        elif ch in 'Xxo':
            if cur: out += [(cur[0], cur[1] * 0.92, p, cur[2]) for p in cur[3]]
            c = H.at(t); cur = [t, st, vel * {'X': 1.15, 'x': 0.9, 'o': 0.6}[ch], sorted({degree(d, c, lo, tonic) for d, lo in voicing})]
        elif cur and ch == '.': out += [(cur[0], cur[1] * 0.92, p, cur[2]) for p in cur[3]]; cur = None
    if cur: out += [(cur[0], cur[1] * 0.92, p, cur[2]) for p in cur[3]]
    return [(t, d, p, min(1, v)) for t, d, p, v in out]


def bassline(H, pat, st=0.5, lo=26, a=None, b=None, vel=0.8, gate=0.85, tonic=2, cyc=None):
    return osti(H, pat, st, lo, tonic, a, b, vel, gate, cyc)


def sh(notes, dt=0, tr=0, v=1.0): return [(t + dt, d, p + tr, min(1, x * v)) for t, d, p, x in notes]


def clip(notes, a, b): return [(t, min(d, b - t), p, v) for t, d, p, v in notes if a - 1e-6 <= t < b - 1e-6]


def ramp(notes, a, b, v0, v1):
    return [(t, d, p, min(1, v * (v0 + (v1 - v0) * min(1, max(0, (t - a) / (b - a)))))) for t, d, p, v in notes]


def grid(pat, at=0, st=0.25, rep=1, vel=1.0):
    """Drum grid 'X...x..o' -> [(beat, vel)]. Levels: X 1.0  x .75  o .5  . rest  , .3"""
    pat = pat.replace(' ', '').replace('|', ''); V = {'X': 1.0, 'x': 0.75, 'o': 0.5, ',': 0.3}
    return [(at + (r * len(pat) + i) * st, V[c] * vel) for r in range(rep) for i, c in enumerate(pat) if c in V]


def roll(a, b, st=0.25, v0=0.2, v1=1.0, curve=1.6):
    n = int(round((b - a) / st)); return [(a + i * st, v0 + (v1 - v0) * (i / max(1, n - 1)) ** curve) for i in range(n)]


def consonance(lines, beats, H=None, st=0.25, tonic=2):
    """Unintended dissonance check on the note data. lines {name: notes}. Reports every pair of
    simultaneous notes from the pitched lines that forms a semitone / major 7th / minor 9th for >= 1 beat,
    and per line the share of on-beat notes that are chord tones / scale tones."""
    ev = [(t, t + d, p, nm) for nm, ns in lines.items() for t, d, p, v in ns]
    ev.sort(); clash = []; act = []
    for e in ev:
        act = [x for x in act if x[1] > e[0] + 1e-6]
        for x in act:
            iv = abs(x[2] - e[2]); ov = min(x[1], e[1]) - e[0]
            if iv and iv % 12 in (1, 11) and ov >= 1.45:
                c = H.at(e[0]) if H else None
                ok = c and {x[2] % 12, e[2] % 12} <= set(c.pcs)
                if not ok: clash.append((round(e[0], 2), round(ov, 2), x[3], x[2], e[3], e[2], c.name if c else ''))
        act.append(e)
    rep = {}
    if H:
        for nm, ns in lines.items():
            if not ns: continue
            w = ct = sc = 0
            for t, d, p, v in ns:
                c = H.at(t); w += d; ct += d * (p % 12 in c.pcs); sc += d * (p % 12 in scale(tonic, c))
            rep[nm] = (round(ct / w, 2), round(sc / w, 2))
    return clash, rep


def dodge(notes, *melodies, mind=1.4):
    """Inner voices give way to the tune: where a held note would sit a semitone (or its octaves) from a
    melody note for longer than an appoggiatura, that stretch moves onto the melody's pitch class."""
    M = sorted((n for m in melodies for n in m), key=lambda n: n[0]); out = []
    for t, d, p, v in notes:
        segs = [(t, t + d, p)]
        for mt, md, mp, _ in M:
            if mt >= t + d or mt + md <= t: continue
            new = []
            for a, b, q in segs:
                x, y = max(a, mt), min(b, mt + md); iv = (mp - q) % 12
                if y - x < mind or iv not in (1, 11): new.append((a, b, q)); continue
                r = q + (1 if iv == 1 else -1)
                if x - a > .05: new.append((a, x, q))
                new.append((x, y, r))
                if b - y > .05: new.append((y, b, q))
            segs = new
        out += [(a, b - a, q, v) for a, b, q in segs]
    return sorted(set(out))
