"""VICTORY stinger, 100 BPM: the motif, then the turn into D major."""
from engine import Cue
from kit import Kit, transitions, shots
from theory import *


def build():
    c = Cue('victory', 100, 4, (2, 'D major'), loop=False, seconds=11.5, seed=91, title='SEVEN STANDS'); B = lambda n: n * 4
    c.sections = [('turn', 0), ('stand', B(2))]; c.watch = ('horns', 'trumpets')
    H = Harmony('Gm Eb | C | D | Dsus4 D'); c.H = H
    m = mel('d4/.75! a4/.25 bb4/1! g4/2 | e4/1.5 g4/.5 c5/2! | a4/1.5! d5/.5 f#5/2! | g5/2 f#5/2', 0, .9)
    m[-1] = (m[-1][0], 3.2, m[-1][2], m[-1][3])
    pv = dodge(flat(pads(H, 50, 74, 4, .85)), m, mind=.9); pv = [(t, d + (1.2 if t + d > 15.9 else 0), p, v) for t, d, p, v in pv]
    K = Kit(c); K.add(kick_low=[(0, .9), (4, .8), (8, 1), (12, .8)], war=grid('X...X...X.X.X.XX X..X..X.XxXxXXXX X.......X.......', 0), snare_big=[(2, .7), (6, .8)], impact=[(8, 1)], crash=[(0, .5), (8, 1)], plate=[(0, .6), (8, .8)], snare=roll(6, 8, .125, .2, .8)); K.render()
    c.orch('horns', 'horns', m, -18, hall=.42, hpf=90, legato=.05)
    c.orch('trumpets', 'trumpets', sh(m, 0, 0, .95), -20, hall=.38, hpf=180, legato=.03, check=False)
    c.orch('violins', 'violins', sh(m, 0, 12, .9), -20.5, hall=.4, hpf=220, legato=.05, check=False)
    c.orch('strings', 'strings', pv, -22, hall=.4, hpf=110)
    c.orch('bones', 'bones', flat(pads(H, 38, 60, 3, .85, drop9=True)), -21, hall=.35, hpf=50)
    c.orch('basses', 'basses', [(x.t, x.d + (1.2 if x.t >= 14 else 0), near(x.bass, 26), .85) for x in H.c], -21, hall=.25, hpf=32)
    c.orch('choir', 'choir', pv, -24, hall=.55, hpf=180)
    c.synth('sub', 'bass_sus', [(x.t, x.d, near(x.bass, 26), .8) for x in H.c], -23, hall=.1, hpf=30, prog=38)
    c.drums('timp', 'timp', roll(6, 8, .25, .2, 1) + [(8, 1), (12, .8)], [38], -22, hall=.4, hpf=36)
    return c
