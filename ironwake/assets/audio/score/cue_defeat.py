"""DEFEAT stinger, 72 BPM: the motif falls instead of rising, and stops on the b2."""
from engine import Cue
from kit import Kit, texture
from theory import *


def build():
    c = Cue('defeat', 72, 3, (2, 'D minor'), loop=False, seconds=11.5, seed=92, title='SIGNAL LOST'); B = lambda n: n * 4
    c.sections = [('fall', 0)]; c.watch = ('horns',)
    H = Harmony('Dm Bb | Gm Eb | Dm'); c.H = H
    m = mel('d4/1.5! a3/.5 bb3/2 | g3/2 eb3/2 | d3/4', 0, .85)
    pv = dodge(flat(pads(H, 50, 70, 4, .7)), m)
    K = Kit(c); K.add(boom=[(0, 1), (8, .9)], war=[(0, .9), (4, .7), (6, .5), (8, .8)], plate=[(0, .8), (8, .6)], heart=[(9, .6), (10, .45), (11, .3)], impact=[(0, .7)]); K.render()
    c.orch('horns', 'horns', m, -19, hall=.6, hpf=70, legato=.08)
    c.orch('celli', 'celli', m, -20, hall=.5, hpf=50, legato=.08, check=False)
    c.orch('strings', 'trem_lo', [n for n in pv if n[2] < 64], -24, [(0, .9), (4, .7), (8, .8), (12, .15)], hall=.55, hpf=90)
    c.orch('pad', 'strings', pv, -23, [(0, .9), (4, .7), (8, .7), (12, .1)], hall=.55, hpf=100)
    c.synth('braam', 'braam', [(0, 3.5, 26, .95), (8, 3.5, 26, .7)], -21, hall=.5, hpf=30, check=False, prog=87)
    c.orch('piano', 'piano', mel('d5/1.5 a4/.5 bb4/2 | g4/4 | d4/4', 0, .5), -25, None, hall=.7, hpf=120)
    texture(c, stem='add', lvl=-30, rate=5)
    return c
