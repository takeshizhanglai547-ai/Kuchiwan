"""PIER SEVEN - thematic material. Home key D minor with the phrygian Eb.

WAKE motif: 1 - 5 - b6 - 4  (D A Bb G), rhythm long-short-long-long. Every cue is built from it:
the theme sequences it (D A Bb G | F C D Bb), the ostinati embed it, act 3 augments it, act 4 gallops it,
victory turns the b6 into a major 6."""
from theory import Harmony, mel, sh

WAKE = (0, 7, 8, 5)

THEME = 'd4/1.5! a4/.5 bb4/2! | g4/3 a4/1 | f4/1.5 c5/.5 d5/2! | bb4/3 c5/1 | d5/1.5! f5/.5 eb5/2! | c5/1.5 d5/.5 a4/2 | bb4/1 a4/1 g4/1 eb4/1'
END1 = 'd4/2 c#4/2'       # half close (A)
END2 = 'd4/4'             # full close
THEME_H = 'Dm Bb | Gm | F Bb | Bb:3 C:1 | Dm Eb | F Am | Gm Eb'
END1_H, END2_H = 'Asus4 A', 'Dm'
COUNTER = 'f5/2 d5/1 f5/1 | g5/1 bb5/1 a5/1 f5/1 | a5/2 f5/1 bb5/1 | d6/1 c6/1 bb5/1 g5/1 | a5/2 g5/1 bb5/1 | a5/1 f5/1 e5/1 c5/1 | g5/1 f5/1 eb5/1 g5/1'
CEND1, CEND2 = 'a5/2 g5/1 e5/1', 'f5/1 e5/1 d5/2'


def theme(at, tr=0, vel=.8, end=2, own=None):
    return mel(THEME + ' | ' + (own or (END1 if end == 1 else END2)), at, vel, tr)


def counter(at, tr=0, vel=.7, end=2, own=None):
    return mel(COUNTER + ' | ' + (own or (CEND1 if end == 1 else CEND2)), at, vel, tr)


def theme_h(at=0, tr=0, end=2, own=None):
    return Harmony(THEME_H + ' | ' + (own or (END1_H if end == 1 else END2_H)), tr, at=at)


def wake(at, root, unit=1.0, vel=.8, durs=(1.5, .5, 2, 4), iv=WAKE):
    """The bare motif from pitch `root`, time-scaled by unit."""
    out = []; t = at
    for d, i in zip(durs, iv): out.append((t, d * unit, root + i, vel)); t += d * unit
    return out
