"""TITLE - PIER SEVEN. 76 BPM, D minor: the motif on a lone horn over the harbour, then the whole theme, broad, and the LIFT with everybody."""
from engine import Cue
from kit import Kit, transitions, texture
from motif import theme, counter, theme_h, lift, lift_h, answer
from theory import *


def build():
    c = Cue('title', 76, 24, (2, 'D minor'), seed=66, title='PIER SEVEN'); B = lambda n: n * 4
    c.sections = [('harbour', 0), ('theme', B(4)), ('LIFT', B(12)), ('tide', B(20))]
    c.watch = ('horn_solo', 'horns', 'violins')
    c.arc = [(0, -3.5), (B(3.5), -2.5), (B(4), -1.8), (B(8), 0), (B(11.9), .8), (B(12), 1.4), (B(19.9), 2), (B(20), 0), (B(24), -3.5)]
    H = Harmony('Dm | Bb | Gm | Gm A') + theme_h(end=1) + lift_h(0, 1) + Harmony('Bb | Gm | Eb | A')
    c.H = H; assert H.t1 == c.beats
    solo = mel('d4/3 a4/1 | bb4/4 | g4/4 | g4/2 e4/2', 0, .6)
    th = theme(B(4), 0, .85, 1); cm = counter(B(4), 0, .7, 1) + mel('d6/2 bb5/2 | bb5/2 g5/2 | g5/2 bb5/2 | a5/2 c#5/2', B(20), .55) + lift(B(12), 0, .9, 1)
    tail = answer(B(12), 0, .85, 1) + mel('d5/3 f5/1 | bb4/2 d5/2 | g4/2 bb4/2 | a4/4', B(20), .7)
    c.lead = solo + th + tail
    cm = dodge(cm, th, tail)
    pv = dodge(flat(pads(H, 50, 74, 4, .6)), solo, th, tail, cm)
    low = dodge([(x.t, x.d, near(x.bass, 26), .7) for x in H.c], solo, th)
    dyn = [(0, .35), (B(3.8), .55), (B(4), .6), (B(8), .8), (B(11.9), .9), (B(12), .9), (B(19.9), 1), (B(20), .7), (B(24), .35)]
    K = Kit(c)
    K.add(war=[(b, v) for b, v in grid('X.......x...x... X.......x.x.x.xx', B(4), rep=8)] + [(B(20), .8)], boom=[(0, .6), (B(4), 1), (B(8), 1), (B(12), 1), (B(16), 1), (B(20), .9)], plate=[(B(b), .8) for b in (4, 8, 10, 12, 14, 16, 18)], crash=[(B(b), .8) for b in (12, 14, 16, 18)], snare_big=grid('........x.......', B(8), rep=12), kick_low=grid('X.........x.....', B(8), rep=12), chain=[(B(1.7), .8), (B(22.4), .8)], anvil=[(B(2.5), .5), (B(21.5), .5)])
    c.kicks = K.kicks(); K.render()
    c.orch('horn_solo', 'horns', solo, -21, hall=.7, hpf=90, legato=.08)
    c.orch('horns', 'horns', th + tail, -18, hall=.42, hpf=90, legato=.06)
    c.orch('bones', 'bones', sh(theme(B(8) - 16, 0, .8, 1), 0, -12)[14:] + sh(answer(B(12), 0, .85, 1), 0, -12), -21.5, hall=.36, hpf=55, legato=.05, check=False)
    c.orch('trumpets', 'trumpets', [n for n in th if n[0] >= B(8)] + lift(B(12), 0, .9, 1), -20, hall=.4, hpf=180, legato=.04)
    c.orch('violins', 'violins', cm, -20.5, hall=.42, hpf=200, legato=.08)
    c.orch('celli', 'celli', sh(th, 0, -12, .9) + lift(B(12), -12, .8, 1), -21.5, hall=.36, hpf=60, legato=.06, check=False)
    c.orch('strings', 'strings', pv, -23, dyn, hall=.45, hpf=110)
    c.orch('basses', 'basses', low, -23, dyn, hall=.3, hpf=32)
    c.synth('sub', 'bass_sus', low, -25, hall=.1, hpf=30, prog=38, duck=3, curve=[(a, (v - .7) * 3) for a, v in dyn])
    c.synth('pad', 'pad', pv, -28, hall=.5, hpf=170, prog=89, curve=[(a, (v - .6) * 3.5) for a, v in dyn])
    c.synth('seq', 'seq_soft', osti(H, '1 5 8 5 10 8 5 8', .5, 50, 2, vel=.5), -29, hall=.5, hpf=140, curve=[(0, -.8), (B(8), 1), (B(20), 1), (B(24), -.8)])
    c.orch('cells', 'violas_spic', [n for n in osti(H, '1! 1 5 1 u5! 5 3 1', .25, 50, 2, vel=.55) if B(8) <= n[0] < B(20)], -26, None, hall=.3, hpf=120)
    c.orch('choir', 'choir', dodge(flat(pads(H, 55, 74, 4, .8, a=B(8), b=B(22))), th, tail, cm), -24, [(0, .3), (B(8), .5), (B(11.9), .8), (B(12), .85), (B(19.9), 1), (B(20), .7), (B(22), .3), (B(24), .3)], hall=.6, hpf=180)
    c.drums('timp', 'timp', roll(B(3), B(4), .25, .1, .8) + roll(B(7), B(8), .25, .15, .9) + [(B(4), .9), (B(8), 1), (B(12), 1), (B(16), 1), (B(20), .9)] + roll(B(11), B(12), .25, .2, 1) + roll(B(19), B(20), .25, .15, .9), [38], -24, hall=.45, hpf=36)
    transitions(c, [(4, 2, .7), (8, 1, .7), (12, 2, 1), (20, 0, .7)], lvl=-25)
    texture(c, stem='add', lvl=-31, rate=5)
    return c
