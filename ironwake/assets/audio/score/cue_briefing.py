"""BRIEFING. 80 BPM, D minor: a pulse, a clock, low piano; the motif only as fragments. Leaves the voice alone."""
from engine import Cue
from kit import Kit, texture
from motif import wake
from theory import *


def build():
    c = Cue('briefing', 80, 12, (2, 'D minor'), seed=77, title='LEDGER'); B = lambda n: n * 4
    c.sections = [('intel', 0), ('risk', B(8))]
    c.target = -21.5; c.arc = [(0, -2.5), (B(4), 0), (B(8), 1), (B(10.5), 1.5), (B(12), -2.5)]
    c.watch = ('piano', 'pulse')
    H = Harmony('Dm | Bb | Gm | Eb | Dm | F | Gm | A | Bb | Gm | Eb | A'); c.H = H; assert H.t1 == c.beats
    pn = wake(0, 62, 1, .6, (1.5, .5, 2, 3)) + mel('d5/1.5 f5/.5 eb5/2 | bb4/4 | f4/1.5 c5/.5 a4/2 | c5/4 | bb4/1.5 a4/.5 g4/2 | e4/4 | r/4 | g4/1.5 d5/.5 bb4/2 | g4/2 eb4/2 | c#4/4', B(2), .55)
    pn = [n for n in pn if n[0] < B(12)]
    pv = dodge(flat(pads(H, 50, 69, 3, .5)), pn)
    K = Kit(c); K.bars(0, 12, heart='X...............|X.........o.....', tick='x...o...x...o.o.'); K.add(chain=[(B(3.6), .6), (B(9.6), .6)]); c.kicks = K.kicks(); K.render({'tick': -1})
    c.synth('pulse', 'seq_soft', osti(H, '1! 1, 5 1, 8 1, 5 1,', .25, 38, 2, vel=.6), -22, hall=.2, hpf=60, duck=3, curve=[(0, -.6), (B(6), .5), (B(8), .8), (B(12), -.6)])
    c.orch('piano', 'piano', pn, -21, None, hall=.55, hpf=90)
    c.orch('piano_lo', 'piano', [(x.t, x.d, near(x.bass, 26), .5) for x in H.c], -24, None, hall=.4, hpf=30, lpf=3500)
    c.orch('strings', 'strings', pv, -25, [(0, .35), (B(7), .6), (B(8), .5), (B(11), .7), (B(12), .35)], hall=.5, hpf=120)
    c.synth('sub', 'bass_sus', [(x.t, x.d, near(x.bass, 26), .5) for x in H.c], -25, hall=.05, hpf=30, prog=38, duck=3, curve=[(0, -.6)] + [(B(12), -.6)])
    c.synth('cold', 'cold', mel('d6/4 | bb5/4 | g5/4 | a5/4', B(8), .5), -28, hall=.7, hpf=250, prog=80)
    texture(c, stem='add', lvl=-30, rate=4)
    return c
