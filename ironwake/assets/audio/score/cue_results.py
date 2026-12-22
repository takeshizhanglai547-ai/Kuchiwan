"""RESULTS. 84 BPM, D minor leaning to F: the smoke clears; the motif rests on major chords, and the LIFT comes back on one piano."""
from engine import Cue
from kit import Kit, texture
from motif import lift, lift_h, answer
from theory import *


def build():
    c = Cue('results', 84, 20, (2, 'D minor'), seed=88, title='LOW WATER'); B = lambda n: n * 4
    c.sections = [('ebb', 0), ('still', B(6)), ('LIFT', B(12))]
    c.target = -21.0; c.arc = [(0, -2.5), (B(3), 0), (B(6), -2.5), (B(8), 0), (B(10.5), 1), (B(12), 0), (B(17), 1.8), (B(18.5), 0), (B(20), -2.5)]
    c.watch = ('piano', 'horns')
    H = Harmony('Bb | F/A | Gm | Dm | Bb | C | Dm | Dm | Gm | Bb | Eb | Fsus4 F') + lift_h(0, 2); c.H = H; assert H.t1 == c.beats
    m = mel('f4/1.5 c5/.5 d5/2 | c5/3 a4/1 | bb4/1.5 a4/.5 g4/2 | f4/4 | d4/1.5 a4/.5 bb4/2 | c5/3 g4/1 | a4/4 | r/4 | g4/1.5 bb4/.5 d5/2 | d5/2 f5/2 | eb5/2 bb4/2 | c5/2 a4/2', 0, .6) + lift(B(12), 0, .62)
    hn = mel('d4/4 | c4/4 | d4/4 | a3/4 | f4/4 | e4/2 g4/2 | f4/1.5 e4/.5 d4/2 | r/4 | bb3/2 d4/2 | f4/4 | g4/4 | f4/4', 0, .5) + answer(B(12), 0, .5)
    pv = dodge(flat(pads(H, 50, 72, 4, .55)), m, hn)
    K = Kit(c); K.bars(0, 20, heart='X...............|X.......o.......'); K.add(chain=[(B(5.6), .5)], anvil=[(B(7.25), .4), (B(19.25), .4)]); c.kicks = K.kicks(); K.render()
    c.orch('piano', 'piano', m, -20, None, hall=.5, hpf=80)
    c.orch('harp', 'harp', osti(H, '1 5 8 10 12 10 8 5', .5, 41, 2, vel=.45), -25, None, hall=.5, hpf=80)
    c.orch('horns', 'horns', hn, -24, hall=.6, hpf=90, legato=.08)
    c.orch('strings', 'strings', pv, -23, [(0, .45), (B(3), .6), (B(6), .5), (B(10), .7), (B(12), .6), (B(17), .85), (B(20), .45)], hall=.5, hpf=110)
    c.orch('celli', 'celli', lift(B(12), -12, .6), -24, hall=.5, hpf=60, legato=.08, check=False)
    c.orch('basses', 'basses', [(x.t, x.d, near(x.bass, 26), .55) for x in H.c], -24, hall=.3, hpf=32)
    c.synth('pad', 'pad', pv, -28, hall=.5, hpf=170, prog=89)
    texture(c, stem='add', lvl=-33, rate=3)
    return c
