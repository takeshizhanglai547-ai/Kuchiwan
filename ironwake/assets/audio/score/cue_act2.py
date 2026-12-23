"""ACT 2 - BLACKOUT. 124 BPM, G minor with cold minor mediants (Gm / Ebm / Bbm). A heartbeat, a pulsing sequencer and
long storm swells; the WAKE motif in augmentation on a cold lead. Bar 36: the storm wall, a four-voice canon on the motif
climbing the circle of fourths; bar 44 is the blackout, everything drops; bar 60 the eye of the storm (the LIFT, one horn)."""
from collections import defaultdict
import numpy as np
import dsp
from engine import Cue
from kit import Kit, transitions, texture, shots
from motif import theme, counter, theme_h, wake, lift, lift_h, answer
from theory import *

SEC = [('pulse', 0), ('signal', 8), ('pressure', 20), ('theme Gm', 28), ('storm wall', 36), ('blackout', 44), ('theme Bbm', 52), ('eye', 60), ('fallout', 68)]


def build():
    c = Cue('act2', 124, 76, (7, 'G minor'), seed=22, title='BLACKOUT'); B = lambda n: n * 4
    c.sections = [(n, B(b)) for n, b in SEC]
    c.arrange('pulse', 'theme Gm', 'pressure', 'storm wall', 'blackout', 'theme Bbm', 'eye', 'fallout', 'signal'); c.split = True
    # the electric act: sequencers, cold lead, bowed metal and storm noise in front; the brass keeps its distance
    c.trim = {'drums': -2.5, 'horns': -1.5, 'bones': -4, 'tpt': -2, 'taiko': -2, 'cold': 3.5, 'glass': 2, 'seq': 3.5, 'drive_seq': 5, 'storm': 4, 'foundry_bowed': 6, 'foundry_grains': 4, 'trem': 1.5, 'choir': -2}
    c.hall = (1.2, (3.8, 2.9, 1.5)); c.tilt = {40: 1, 80: 1, 160: -1.5, 400: -2.5, 1000: -.5, 2500: 1, 5000: 2.5, 10000: 4, 15000: 3}
    H = Harmony('Gm | Gm | Ebm/Gb | Ebm/Gb | Gm | Gm | Abm | D | Gm | Ebm | Ab | Ab | Bbm | Gb | Ebm | D | Gm | Eb | Cm | D | Gm | Gm | Ebm | Ebm | Cm | Ab | Gm | D')
    H = H + theme_h(tr=5, end=1) + Harmony('Gm | Cm | Cm | Fm | Fm | Bbm | Bbm | D') + Harmony('Gm | Gm | Abm | Abm | Gm | Gm | Ebm | F') + theme_h(tr=8, end=2) + lift_h(5, 1) + Harmony('Gb | Ebm | Cm | Ab | Gm | Ebm | Ab | D')
    c.H = H; assert H.t1 == c.beats, H.t1
    L = defaultdict(list)
    c.watch = ('cold', 'horns', 'kick', 'bass')
    c.arc = [(0, -3), (B(8), -2), (B(19), -1), (B(20), 0), (B(28), 1), (B(35.9), 1), (B(36), -.6), (B(43.9), 2), (B(44), -2.5), (B(48), -3), (B(51.9), .5), (B(52), 2), (B(59.9), 2), (B(60), -4), (B(65), -2.5), (B(68), -.3), (B(74), -1.5), (B(76), -3)]
    inn = lambda n, *sp: [x for x in n if any(B(a) <= x[0] < B(b) for a, b in sp)]
    # --- cold lead: motif at half speed, each statement a chord higher
    sig = mel('g4/3 d5/1 | eb5/4 | c5/4 | r/4 | bb4/3 f5/1 | gb5/4 | eb5/4 | d5/4 | g5/3 d6/1 | eb6/3 d6/1 | c6/2 bb5/2 | a5/4', B(8), .8)
    ghost = mel('g5/3 d6/1 | eb6/4 | db6/4 | r/4 | d5/2 g5/2 | bb5/4 | bb5/3 ab5/1 | a5/4', B(44), .6)
    L['cold'] = mel('r/4 | r/4 | bb5/4 | gb5/4 | r/4 | d5/3 g5/1 | eb5/4 | d5/4', 0, .55) + sig + ghost + mel('bb5/4 | gb5/4 | g5/3 eb5/1 | c5/4 | bb5/4 | gb5/4 | eb5/4 | d5/4', B(68), .6)
    # --- pulse engine
    seq = osti(H, '1! 8 5 8 1 8 u5 5 1! 8 5 10 8 5 3 5', .25, 43, 7, vel=.65)
    L['seq'] = inn(seq, (0, 44), (48, 76))
    L['pulse'] = inn(osti(H, 'b! b, b b, b! b, b b,', .5, 31, 7, vel=.75), (0, 44), (47, 60), (64, 76))
    L['bass'] = inn(osti(H, 'b! . . b . b b . b! . b . . b b b', .25, 31, 7, vel=.8, gate=.9), (20, 44), (52, 60), (68, 74))
    # --- strings: sul ponticello-like tremolo cold floor, spiccato cells under pressure
    pv = pads(H, 55, 79, 4, .55)
    L['trem'] = flat(pv)
    L['low'] = [(ch.t, ch.d, near(ch.bass, 31), .7) for ch in H.c]
    L['spic'] = inn(osti(H, '1! 1, 1 1! 1, 1 u1! 1 1! 1, 1 3! 1, 1 5 3', .25, 43, 7, vel=.68), (20, 44), (52, 60), (68, 72))
    L['vspic'] = inn(osti(H, '8! 5, 8 10! 5, 8 12! 8 8! 5, 8 10! 5, 8 10 12', .25, 55, 7, vel=.62), (24, 44), (52, 60), (68, 70))
    # --- brass
    L['horns'] = wake(B(20), 55, 2, .75, (1.5, .5, 1, 1), (0, 7, 5, 3)) + wake(B(22), 51, 2, .8, (1.5, .5, 1, 1), (0, 7, 5, 3)) + mel('c4/3 g4/1 | ab4/3 c5/1 | bb4/2 g4/2 | f#4/4', B(24), .82) + theme(B(28), 5, .82, 1) + theme(B(52), 8, .92, 2)
    # --- storm wall: canon at the fourth (celli - violas - violins - horns), each voice goes on with the countersubject
    SUB, CSU = 'g3/1.5! d4/.5 eb4/2! | c4/1.5 d4/.5 eb4/1 g4/1', 'g4/1 f4/.5 eb4/.5 c4/1 eb4/1 | f4/1 eb4/.5 d4/.5 c4/1 ab3/1'
    L['c1'] = mel(SUB + ' | ' + CSU, B(36), .85) + mel(CSU, B(40), .8, -7) + mel('db3/1.5 f3/.5 bb3/2 | a3/2 d3/2', B(42), .85)
    L['c2'] = mel(SUB, B(38), .85, 5) + mel(CSU, B(40), .82, 5) + mel(CSU.split('|')[0], B(42), .84, -2) + mel('a4/1.5 f#4/.5 d4/2', B(43), .9)
    L['c3'] = mel(SUB, B(40), .88, 22) + mel(CSU.split('|')[0], B(42), .88, 22) + mel('f#6/1.5! d6/.5 a5/2', B(43), .95)
    L['c4'] = mel(SUB.split('|')[0], B(42), .95, 3) + mel('d5/1.5! a4/.5 f#4/2', B(43), .95)
    # --- the eye: one horn has the LIFT, piano and harp answer
    eye = lift(B(60), -7, .66, 1); L['horns'] += eye
    L['eye_p'] = answer(B(60), 5, .5, 1)
    L['tpt'] = theme(B(52), 8, .85, 2)
    L['vlns'] = counter(B(28), 5, .74, 1) + counter(B(52), 8, .84) + mel('db6/2 bb5/2 | bb5/4 | g5/4 | eb5/2 c5/2', B(68), .6)
    L['bones'] = rhythm(H, 'X.....x-..x.....', [('1', 43), ('5', 43), ('1', 31)], .25, B(20), B(44), .8, 7) + rhythm(H, 'X.....x-..x.x-..', [('1', 43), ('5', 43), ('1', 31)], .25, B(52), B(72), .85, 7)
    # --- kit
    K = Kit(c)
    K.bars(36, 8, kick='X..x..x...X..x.. X..x..x..xX..xx.', snare_big='........X.......', ghost='..o....o..o....o', hat='xoxoxoxoxoxoxoxo', war='X..X..X...X..X.. X..X..X.X.X.X.XX', anvil='....x.......x...')
    K.bars(64, 4, war='X...............|X.......X.......|X..X..X.X..XX.XX|X.X.X.X.XXXXXXXX')
    K.bars(0, 8, heart='X..o....X..o....', tick='o...x...o...x.o.')
    K.bars(8, 12, kick_low='X.........x.....', tick='o.o.x.o.o.o.x.oo', snare_big='............x...', war='X...............|..........x..x..')
    K.bars(20, 16, kick='X.....x...X..... X.....x..xX...x.', snare='....X.......X...', ghost='..........o....o', hat='x.oxx.oxx.oxx.ox', war='X..X......X..X..', plate='X...............|................')
    K.bars(44, 1, boom='X...............')
    K.bars(46, 6, heart='X..o............|X..o....X..o....')
    K.bars(49, 3, war='X...............|X.......X.......|X..X..X.X..XX.XX')
    K.bars(52, 8, kick='X..x..x...X..x.. X..x..x..xX..xx.', snare='....X.......X...', ghost='..o....o..o....o', hat='xoxoxoxoxoxoxoxo', hat_open='......x.........', war='X..X..X...X..X..', anvil='............x...|......x.........')
    K.bars(68, 8, kick='X.....x...X.....', snare='....X.......X...', hat='x.o.x.o.x.o.x.o.', tick='o.o.x.o.o.o.x.oo')
    K.add(boom=[(0, .7), (B(20), .8), (B(28), .8), (B(52), 1), (B(68), .7)], hiss=[(B(b) + 2, .7) for b in range(1, 76, 5)], chain=[(B(b) + 3.5, .7) for b in range(3, 76, 7)])
    K.add(snare=roll(B(51), B(52), .25, .2, .9))
    for b, k in ((19, 0), (27, 1), (35, 2), (43, 2), (59, 1), (67, 0), (75, 0)): K.fill(b, k)
    K.bars(0, 44, 'base', heart='X..o....X..o....', tick='....o.....o...x.', vel=.8); K.bars(46, 30, 'base', heart='X..o....X..o....', tick='....o.....o...x.', vel=.8)
    c.kicks = K.kicks()
    K.render({'heart': -1})
    c.lead = L['horns'] + sig + L['c1']
    # storm swells: noise fronts that crest on section lines and every eighth bar
    rg = np.random.default_rng(3); n = c.N
    sw = [(0, .25), (B(6), .5), (B(7.9), 1), (B(8.2), .15), (B(14), .2), (B(15.9), .7), (B(16.3), .1), (B(18), .3), (B(19.9), 1), (B(20.2), .2), (B(27.9), .6), (B(28.1), .15), (B(34), .3), (B(35.95), .8), (B(36.3), .2), (B(43.95), 1), (B(44.05), .02), (B(45), .1), (B(48), .8), (B(49.5), .25), (B(51.9), 1), (B(52.2), .2), (B(59.9), .9), (B(61), .1), (B(66), .3), (B(67.9), .9), (B(68.2), .3), (B(72), .6), (B(74), .2), (B(76), .25)]
    if not __import__('engine').DRY:
        w = np.stack([rg.normal(0, 1, n) for _ in range(2)]).astype('f4'); cv = c.beat_curve(sw, 4096)
        w = dsp.svf(np.concatenate([w[:, -48000:], w], -1), np.concatenate([[600.] * 60, 280 * 2 ** (cv * 3.6)]), .9, 1)[:, -n:] * c.full(cv ** 1.5)
        c.fx('storm', w, -31, stem='base', hall=.3, hpf=120, lpf=9000)
    L['vlns'] = dodge(L['vlns'], L['horns'])
    L['trem'] = dodge(L['trem'], L['cold'], L['horns'], L['vlns'])
    L['low'] = dodge(L['low'], L['horns'], L['cold'])
    dyn = [(0, .4), (B(6), .5), (B(7.9), .85), (B(8), .4), (B(15.5), .7), (B(16), .45), (B(19.9), .85), (B(20), .5), (B(35.9), .9), (B(43.9), .95), (B(44), .12), (B(48), .4), (B(51.9), .95), (B(52), .7), (B(59.9), .8), (B(60), .4), (B(67.9), .8), (B(68), .6), (B(76), .4)]
    c.orch('trem', 'trem_hi', L['trem'], -26, dyn, stem='base', hall=.4, hpf=160, lduck=1)
    c.synth('pad', 'pad', L['trem'], -29, stem='base', hall=.45, hpf=170, duck=2.5, prog=89, curve=[(a, (v - .5) * 3) for a, v in dyn], over=dict(det=16, cut=520))
    c.orch('low_str', 'basses', L['low'], -26, dyn, stem='base', hall=.2, hpf=36, lpf=3000)
    c.synth('seq', 'seq_soft', L['seq'], -25, stem='base', hall=.3, hpf=110, duck=3, prog=81, curve=[(0, -.8), (B(8), 0), (B(19), .8), (B(28), 1.3), (B(44), .6), (B(48), -1), (B(52), 1.4), (B(68), .8), (B(76), -.8)])
    c.synth('pulse', 'bass_pulse', L['pulse'], -23, stem='base', hall=.02, duck=5, prog=38, curve=[(0, -.7), (B(20), .3), (B(44), .5), (B(47), -1), (B(52), .7), (B(76), -.6)])
    c.synth('bass', 'bass_drive', L['bass'], -20, hall=.02, duck=7, prog=38, hpf=34, curve=[(0, 0), (B(20), -.4), (B(28), .4), (B(44), .5), (B(52), .7), (B(76), -.3)])
    c.synth('cold', 'cold', L['cold'], -22, stem='base', hall=.6, hpf=200, prog=80)
    c.orch('glass', 'glass', sh([x for x in L['cold'] if x[1] >= 1], .5, 0, .8), -28, None, stem='base', hall=.7, hpf=300, check=False)
    c.orch('spic', 'celli_spic', L['spic'], -23.5, None, hall=.18, hpf=70, eq=[('peak', 2600, 2, .8)])
    c.orch('vspic', 'violas_spic', L['vspic'], -25.5, None, hall=.22, hpf=140)
    c.synth('drive_seq', 'seq', inn(osti(H, '8 5 8 12 8 5 10 8', .25, 55, 7, vel=.6), (28, 44), (52, 60), (68, 72)), -29, hall=.3, hpf=300, curve=[(0, 0), (B(28), -.5), (B(44), 1), (B(52), .3), (B(68), 1.3), (B(72), 0)])
    c.orch('canon_lo', 'celli', L['c1'], -19, hall=.3, hpf=80, legato=.05, check=False)
    c.orch('canon_mid', 'violas', L['c2'], -20, hall=.32, hpf=120, legato=.05, check=False)
    c.orch('canon_hi', 'violins', L['c3'], -20, hall=.34, hpf=220, legato=.05, check=False)
    c.orch('canon_brass', 'horns', L['c4'] + sh(L['c3'], 0, -12), -19, hall=.34, hpf=90, legato=.04, check=False)
    c.orch('eye_piano', 'piano', L['eye_p'], -24, None, stem='base', hall=.6, hpf=120, check=False)
    c.orch('eye_harp', 'harp', inn(osti(H, '1 5 8 10 12 10 8 5', .5, 43, 7, vel=.45), (60, 68)), -26, None, stem='base', hall=.5, hpf=80)
    c.orch('horns', 'horns', L['horns'], -18.5, hall=.36, hpf=90, legato=.05)
    c.orch('tpt', 'trumpets', L['tpt'], -21.5, hall=.32, hpf=180)
    c.orch('violins_cm', 'violins', L['vlns'], -21.5, hall=.34, hpf=220, legato=.05)
    c.orch('bones', 'bones', L['bones'], -21, None, hall=.26, hpf=50, gate=1, lduck=1.5)
    c.synth('braam', 'braam', [(B(b), 5, near(H.at(B(b)).bass, 31), .9) for b in (20, 28, 36, 52, 68)] + [(B(44), 7, 31, 1)], -21, hall=.4, hpf=34, check=False, prog=87)
    c.drums('taiko', 'taiko', [x for x in grid('X.....x...X..x.. X..x..x...X.xxxx', B(20), rep=28) if x[0] < B(44) or B(52) <= x[0] < B(60) or x[0] >= B(68)], [45, 43, 47], -21, hall=.3, hpf=35)
    c.orch('choir', 'choir', dodge(flat(pads(H, 55, 74, 3, .7, a=B(44), b=B(68))), L['horns'], L['cold'], L['vlns']), -26, [(0, .5), (B(44), .3), (B(51.9), .9), (B(52), .7), (B(68), .5), (B(76), .5)], hall=.55, hpf=200)
    transitions(c, [(8, 0, .4), (20, 3, .9), (28, 1, .6), (36, 1, .9), (44, 2, 1), (52, 4, 1), (60, 0, .7), (68, 2, .8), (76, 1, 0)])
    texture(c, lvl=-34, rate=6)
    return c
