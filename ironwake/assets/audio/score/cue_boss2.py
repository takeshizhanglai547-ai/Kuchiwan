"""ACT 4, phase 2 - LIMITER RELEASE. 166 BPM, E minor -> G minor -> F sharp minor -> A minor: a tone up, denser, choir on
top, blast-beat drums; a half-time chorale (the motif turned upward) before the last climb."""
from collections import defaultdict
from cue_act4 import ride
from engine import Cue
from kit import Kit, transitions, texture
from motif import theme_h, counter, wake, lift, lift_h, answer
from theory import *

SEC = [('release', 0), ('theme Em', 8), ('theme Gm', 16), ('furnace', 24), ('chorale', 32), ('climb', 40), ('theme F#m', 44), ('LIFT Am', 52), ('theme Am', 60), ('turn', 68)]
CHOR = 'e5/3 g5/1! | a5/3 f#5/1 | b5/4! | d5/2 g5/2 | e5/3 g5/1! | c6/3 a5/1 | a5/2 c6/2 | b5/2 d#6/2!'


def build():
    c = Cue('boss2', 166, 72, (4, 'E minor'), seed=55, title='LIMITER RELEASE'); B = lambda n: n * 4
    c.sections = [(n, B(b)) for n, b in SEC]
    # phase 2 opens on its climax (the runtime cuts everything to silence and hits this downbeat); the half-time chorale and
    # the first statements follow as the breakdown, the climb leads back into the top
    c.arrange('theme F#m', 'LIFT Am', 'theme Am', 'turn', 'release', 'theme Em', 'theme Gm', 'furnace', 'chorale', 'climb')
    c.trim = {'gtr': 8, 'drums': -2.5, 'bass': -1, 'lead': 1, 'tpt': 1, 'horns': 1}
    c.hall = (.85, (2.8, 2.1, 1.0)); c.tilt = {40: -1, 90: 0, 630: 1, 1250: 2, 2500: 2.5, 5000: 2.5, 12000: 1}
    c.watch = ('horns', 'lead', 'choir', 'kick', 'bass')
    c.arc = [(0, .4), (B(7.9), .6), (B(8), .4), (B(15.9), .8), (B(16), 1.4), (B(23.9), 1.4), (B(24), -.4), (B(31.9), 1), (B(32), -4), (B(39.9), -1.8), (B(40), -2), (B(43.9), 1.2), (B(44), 2.2), (B(52), 2.8), (B(67.9), 2.8), (B(68), .8), (B(71), .3), (B(72), -.5)]
    H = Harmony('Em | Em | F | Em | C | D | F | B') + theme_h(tr=2, own='C') + theme_h(tr=5, own='F#') + Harmony('Em | Bbm | Em | Bbm | C | C#dim | D | B | C | D | Em | G/D | C | Am | F | B | D | D | C# | C#') + theme_h(tr=4, own='C') + lift_h(7, 1) + theme_h(tr=7) + Harmony('F | G | F | B')
    c.H = H; assert H.t1 == c.beats, H.t1
    L = defaultdict(list); inn = lambda n, *sp: [x for x in n if any(B(a) <= x[0] < B(b) for a, b in sp)]
    L['celli'] = inn(osti(H, '1! 1 1 u1 1! 1 5 1 1! 1 u5 5 3! 1 u1 1', .25, 36, 4, vel=.74), (0, 32), (40, 72))
    L['vln16'] = inn(osti(H, '8! 5 8 10 12 10 8 5 15! 12 10 8 12 10 8 5', .25, 52, 4, vel=.66), (8, 24), (44, 68)) + inn(osti(H, '8! 8 u8 8 8! 8 10 u8', .25, 52, 4, vel=.7), (0, 8), (24, 32), (40, 44))
    L['horns'] = mel('e4/1.5! b4/.5 c5/2! | b4/4 | f4/1.5! c5/.5 a4/2 | b4/4 | c5/1.5 g4/.5 e5/2 | d5/1.5 a4/.5 f#5/2 | f5/2 c5/2 | d#5/2 b4/2', 0, .85) + ride(B(8), 2, .9, 'g4/2 e4/2') + ride(B(16), 5, .93, 'c#4/2 a#3/2') + mel('e4/.75! b4/.25 c5/1! b4/2 | bb4/.75! f5/.25 gb5/1! f5/2 | e5/.75! b4/.25 c5/1 b4/2 | bb4/.75! f5/.25 gb5/1! f5/2 | g4/2 c5/2 | g4/2 e5/2 | f#5/2 a4/2 | b4/2 d#5/2', B(24), .9) + mel(CHOR, B(32), .78, -12) + mel('f#4/2 a4/2 | d5/4 | f4/2 g#4/2 | c#5/4', B(40), .88) + ride(B(44), 4, .97, 'g4/2 e4/2') + answer(B(52), -5, 1, 1) + ride(B(60), 7, 1) + mel('a4/2 c5/2 | b4/2 d5/2 | c5/2 f5/2 | d#5/2 b4/2', B(68), .88)
    L['tpt'] = ride(B(16), 5, .84, 'c#4/2 a#3/2') + ride(B(44), 4, .88, 'g4/2 e4/2') + lift(B(52), -5, .98, 1) + ride(B(60), 7, .92) + mel('r/4 | r/2 bb5/.5! f5/.5 bb5/1! | r/4 | r/2 bb5/.5! f5/.5 bb5/1! | c5/1.5 e5/.5 g5/2 | r/4 | d5/1.5 f#5/.5 a5/2 | r/4', B(24), .85)
    L['lead'] = ride(B(44), 16, .8, 'g4/2 e4/2') + lift(B(52), 7, .85, 1) + ride(B(60), 7, .85) + mel('e5/.5! b5/.5 c6/.5 b5/.5 a5/.5 g5/.5 f#5/.5 g5/.5 | f5/.5! bb5/.5 db6/1 bb5/2', B(24), .85) + mel('e5/.5! b5/.5 c6/.5 b5/.5 a5/.5 g5/.5 f#5/.5 g5/.5 | f5/.5! bb5/.5 db6/1 bb5/2', B(26), .88)
    L['vcm'] = counter(B(8), 2, .76, own='c5/2 e5/2') + counter(B(16), 5, .8, own='f#5/2 c#5/2') + mel(CHOR, B(32), .8) + counter(B(44), 4, .86, own='c5/2 e5/2') + lift(B(52), 7, .95, 1) + counter(B(60), 7, .9) + mel('f5/2 a5/2 | g5/2 b5/2 | a5/2 c6/2 | b5/4', B(68), .8)
    L['stabs'] = rhythm(H, 'X..X..X.X..X..X.', [('1', 38), ('5', 38), ('8', 38), ('10', 38)], .25, 0, B(32), .85, 4) + rhythm(H, 'X..X..X.X..X..X.', [('1', 38), ('5', 38), ('8', 38), ('10', 38)], .25, B(40), B(72), .9, 4)
    K = Kit(c)
    for a, n in ((0, 8), (24, 8)): K.bars(a, n, kick='XxxxX.xxXxxxX.xx XxxxX.xxX.xxXxxx', snare='....X.......X...', ghost='..o..o.o.o...o.o', hat='xoxoxoxoxoxoxoxo', war='X..X..X.X..X..X.', anvil='X...............|......x.......x.')
    for a, n in ((8, 16), (44, 8), (60, 8)): K.bars(a, n, kick='X.xxX.xxX.xxX.xx X.xxX.xxXxxxXxxx', snare='....X.......X...|....X..x..x.X..x', ghost='..o..o.o.o...o.o', hat='xoxoxoxoxoxoxoxo', hat_open='..x...x...x...x.', war='X..X..X...X..X..', anvil='..............x.|......x.........', plate='X...............|................')
    K.bars(52, 8, kick='X...X..xX...X.x. X...X..xX.xxXxxx', snare='....X.......X... ....X..x....X.xx', ghost='..o....o.o....o.', hat_open='X...x...X...x...', hat='..x...x...x...x.', war='X.....X.X.....X. X..X..X.X..X.XXX', plate='X.......X.......', anvil='........x.......'); K.add(crash=[(B(b), .9) for b in (52, 54, 56, 58, 60)])
    K.bars(32, 8, kick_low='X.........x.....', snare_big='........X.......', war='X..x..X...x..x..', plate='X...............')
    K.bars(40, 4, kick='X...X...X...X...', war='XxXxXxXxXxXxXxXx'); K.add(snare=roll(B(40), B(43), .25, .2, .9) + roll(B(43), B(44), .125, .6, 1))
    K.bars(68, 4, kick='XxxxX.xxXxxxX.xx', snare='....X.......X...', hat='xoxoxoxoxoxoxoxo', war='X..X..X.X..X..X.')
    for b, k in ((7, 1), (15, 0), (23, 2), (31, 1), (39, 0), (51, 2), (59, 1), (67, 0), (71, 2)): K.fill(b, k)
    K.add(tick=grid('x.o.o.x.o.x.o.o.', 0, rep=72))
    c.kicks = K.kicks(); K.render({'kick': .5, 'snare': .5})
    c.lead = L['horns']
    L['vcm'] = dodge(L['vcm'], L['horns'], mind=.95)
    pv = dodge(flat(pads(H, 52, 76, 4, .7)), L['horns'], L['vcm'], L['lead'])
    dyn = [(0, .7), (B(31.9), .85), (B(32), .55), (B(43.9), .95), (B(44), .9), (B(72), .8)]
    c.orch('celli', 'celli_spic', L['celli'], -22.5, None, hall=.16, hpf=70, eq=[('peak', 2600, 2.5, .8)], duck=1.5)
    c.chugs('chug', inn(rhythm(H, 'XxxxX.xxXxxxX.xx', [('1', 26)], .25, 0, None, .9), (0, 32), (44, 52), (60, 72)) + inn(rhythm(H, 'X---X---X---X-x-', [('1', 26)], .25, 0, None, .9), (52, 60)), -21.5, hall=.06, hpf=75, lduck=1.5, duck=2, eq=[('peak', 1900, -2, .9)])
    c.synth('bass', 'bass_drive', inn(osti(H, 'b! b b b b! . b b b! b b b b! . b B', .25, 26, vel=.88, gate=.85), (0, 32), (40, 72)), -18, hall=.02, duck=7, hpf=34, prog=38, curve=[(0, .4), (B(32), .8), (B(40), -.8), (B(44), 1), (B(72), .4)])
    c.synth('bass_ch', 'bass_sus', [(x.t, x.d, near(x.bass, 26), .7) for x in H.c if B(32) <= x.t < B(40)], -22, hall=.1, hpf=30, prog=38)
    c.orch('vln16', 'violins_spic', L['vln16'], -24, None, hall=.24, hpf=200, lduck=1)
    c.synth('seq', 'seq', osti(H, '8 5 10 8 12 8 10 5', .25, 52, 4, vel=.6), -28.5, hall=.28, hpf=300, duck=2, curve=[(0, .3), (B(24), 1.2), (B(32), -.6), (B(44), 1.2), (B(72), .3)])
    c.orch('horns', 'horns', L['horns'], -17.5, hall=.3, hpf=90, legato=.03)
    c.orch('horn_bones', 'bones', sh(L['horns'], 0, -12), -22, hall=.26, hpf=50, legato=.02, check=False)
    c.orch('tpt', 'trumpets', L['tpt'], -20.5, hall=.28, hpf=200, legato=.02)
    c.synth('lead', 'lead', L['lead'], -21.5, hall=.3, hpf=220)
    c.synth('lead_dbl', 'super', inn(sh(L['horns'], 0, 0, .8), (8, 24), (44, 52), (60, 68)) + sh(inn(L['tpt'], (52, 60)), 0, 0, .8), -25, hall=.3, hpf=200, check=False)
    c.orch('violins_cm', 'violins', L['vcm'], -20.5, hall=.34, hpf=220, legato=.04)
    c.orch('stabs', 'stabs', L['stabs'], -21.5, None, hall=.24, hpf=60, lduck=2, gate=1)
    c.orch('pad', 'strings', pv, -25.5, dyn, hall=.36, hpf=130, lduck=1.5)
    c.synth('padsyn', 'pad', pv, -29, hall=.4, hpf=180, duck=2, prog=89)
    ch = dodge(flat(pads(H, 55, 76, 4, .85, a=0, b=B(32))) + mel(CHOR, B(32), .9) + mel(CHOR, B(32), .9, -12) + flat(pads(H, 55, 76, 4, .95, a=B(40), b=B(72))), L['horns'], L['vcm'], L['lead'])
    c.orch('choir', 'choir', ch, -22.5, [(0, .7), (B(8), .55), (B(31), .8), (B(32), .85), (B(44), .95), (B(72), .75)], hall=.45, hpf=200)
    c.synth('braam', 'braam', [(B(b), 3.5, near(H.at(B(b)).bass, 26), .9) for b in (0, 2, 4, 6, 24, 25, 26, 27, 32, 36)], -22, hall=.36, hpf=34, check=False, prog=87)
    c.drums('taiko', 'taiko', grid('X..X..X.X.X..X.. X..X..X.X.X.XXXX', 0, rep=36), [48, 45, 50, 43], -20, hall=.28, hpf=35)
    c.drums('timp', 'timp', [(B(b), .95) for b in (0, 8, 16, 24, 32, 44, 52, 60, 68)] + roll(B(42), B(44), .25, .2, 1) + roll(B(39), B(40), .25, .2, .8), [40, 40, 43, 40, 36, 42, 41, 45, 41], -24, hall=.3)
    transitions(c, [(0, 1, 1), (8, 1, .9), (16, 1, .9), (24, 0, 1), (32, 0, 1), (44, 4, 1), (52, 1, 1), (60, 1, .9), (68, 0, .8)])
    texture(c, stem='add', lvl=-36)
    return c
