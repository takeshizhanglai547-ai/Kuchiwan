"""ACT 3 - BULWARK. 96 BPM half-time, C minor -> E flat minor. The siege walker: war drums on a 3+3+2 stomp, the WAKE
motif in giant augmentation in tubas and basses, theme at half speed in the full low brass. Bar 36 brings the column: a
repeated-note war march that starts in one bassoon and ends in the whole brass, trumpets answering; bar 56 the LIFT at walking-fortress size."""
from collections import defaultdict
from engine import Cue
from kit import Kit, transitions, texture, shots
from motif import wake, lift, lift_h, answer
from theory import *

SEC = [('footfall', 0), ('bulwark', 8), ('siege', 16), ('hull', 28), ('column', 36), ('breach Ebm', 48), ('LIFT Cm', 56), ('aftershock', 64)]
MARCH = 'c4/.75! c4/.25 c4/.5 d4/.5 eb4/1! g4/1 | f4/1.5 eb4/.5 d4/2 | c4/.75! c4/.25 c4/.5 eb4/.5 g4/1 c5/1 | bb4/1.5 ab4/.5 g4/2 | ab4/.75! ab4/.25 ab4/.5 bb4/.5 c5/1 eb5/1 | db5/1.5 c5/.5 ab4/2 | g4/1.5! ab4/.5 g4/1 eb4/1 | d4/2 g4/2'
MARCH2 = 'f4/.75! f4/.25 f4/.5 g4/.5 ab4/1 c5/1 | db5/1.5 c5/.5 ab4/1 f4/1 | eb4/.75! eb4/.25 eb4/.5 f4/.5 ab4/1 c5/1 | bb4/2 d5/2'
MARCH_H = 'Cm | Bb | Cm | Eb | Ab | Db | Cm/G | G | Fm | Db | Ab | Bb7'
AUG = 'c4/3 g4/1! | ab4/4 | f4/4 | f4/2 g4/2 | eb4/3 bb4/1! | c5/4 | ab4/4 | ab4/2 bb4/2'
AUG_H = 'Cm | Ab | Fm | Fm Gm | Eb | Ab | Fm | Ab Bb'
CTR = 'g4/2 eb4/2 | c5/2 eb5/2 | c5/2 ab4/1 c5/1 | c5/2 d5/2 | bb4/2 g4/2 | ab4/2 eb5/2 | c5/2 f5/2 | eb5/2 f5/2'


def build():
    c = Cue('act3', 96, 72, (0, 'C minor'), seed=33, title='BULWARK'); B = lambda n: n * 4
    c.sections = [(n, B(b)) for n, b in SEC]
    c.arrange(('footfall', 4), 'siege', 'column', 'breach Ebm', 'LIFT Cm', 'aftershock', 'hull'); c.split = True
    # the siege act: low brass and struck iron in a huge dead hall, few small notes
    c.trim = {'drums': -2, 'hat': -8, 'tick': -3, 'anvil': 6, 'plate': 3.5, 'pipe': 4, 'tubas': 2, 'tubas_oct': 1.5, 'bones_theme': 2, 'cells': -2.5, 'vcells': -4, 'vlns': -2, 'tpt': -1, 'foundry_bowed': 3, 'choir': -1}
    c.hall = (1.45, (5.0, 3.6, 1.2)); c.tilt = {35: 2, 80: 1.5, 160: 1.5, 315: 1, 1000: 0, 2500: -1.5, 6300: -2.5, 12000: -3}
    c.watch = ('tubas', 'bones_theme', 'kick_low', 'bass', 'solo')
    c.arc = [(0, -2), (B(7.5), -.5), (B(8), 0), (B(16), 1), (B(27.9), 1), (B(28), -4), (B(33), -3), (B(35.9), -2), (B(36), -2.8), (B(40), -1.5), (B(44), 0), (B(47.9), 1), (B(48), 1.7), (B(55.9), 2), (B(56), 2.6), (B(63.9), 2.6), (B(64), 0), (B(72), -2)]
    H = Harmony('Cm | Cm | Db | Cm | Cm | Cm | Ab | Bbm | Cm | Ab | Fm | Db | Cm | Ab | Fm Bbm | G | ' + AUG_H + ' | Cm | Db | Bbm | G | Cm | Cm | Fm | Fm | Db | Db | G | G7 | ' + MARCH_H)
    H = H + Harmony(AUG_H, 3) + lift_h(-2, 1) + Harmony('Cm | Db | Ab | Fm | Cm | Db | Fm | G')
    c.H = H; assert H.t1 == c.beats, H.t1
    L = defaultdict(list); inn = lambda n, *sp: [x for x in n if any(B(a) <= x[0] < B(b) for a, b in sp)]
    # --- giant motif
    L['tubas'] = mel('c2/3 g2/1 | ab2/4! | db3/3 ab2/1 | g2/4 | c2/3 g2/1 | ab2/3 g2/1 | eb2/2 ab2/2 | bb2/2 f2/2', 0, .8) + mel('c3/3 g3/1 | ab3/4! | f3/4 | db3/3 f3/1 | c3/3 g3/1 | c4/4! | ab3/2 bb3/2 | b3/2 g3/2', B(8), .9)
    L['theme'] = mel(AUG + ' | c5/3 eb5/1! | db5/4 | bb4/3 c5/1 | g4/4', B(16), .85, -12) + mel('|'.join(MARCH.split('|')[4:]), B(40), .82, -12) + mel(MARCH2, B(44), .9, -12) + mel(AUG, B(48), .97, -9) + answer(B(56), -14, .97, 1)
    L['horns'] = mel(AUG + ' | c5/3 eb5/1! | db5/4 | bb4/3 c5/1 | b4/4', B(16), .82) + mel(AUG, B(48), .95, 3) + mel(MARCH2, B(44), .86) + lift(B(56), -14, .97, 1) + mel('c4/3 g4/1! | ab4/4 | eb4/2 c4/2 | f4/3 ab4/1 | g4/3 eb4/1 | f4/4 | ab4/2 f4/2 | g4/2 d4/2', B(64), .75)
    L['tpt'] = mel(AUG, B(48), .9, 15) + mel('r/4 | r/2 bb4/.75! bb4/.25 d5/1 | r/4 | r/2 g4/.75! bb4/.25 eb5/1', B(40), .78) + sh(mel(MARCH2, B(44), .88), 0, 0) + lift(B(56), -2, .95, 1)
    L['vlns'] = mel(CTR, B(16), .62, 12) + mel('eb6/2 c6/2 | ab5/2 f5/2 | f5/2 db5/2 | d5/4', B(24), .7) + mel(CTR, B(48), .85, 15) + mel('ab5/2 c6/2 | db6/2 ab5/2 | c6/2 ab5/2 | d6/2 f6/2', B(44), .75) + lift(B(56), 10, .9, 1) + mel('eb6/2 c6/2 | db6/2 ab5/2 | c6/4 | ab5/2 c6/2 | eb6/4 | db6/2 ab5/2 | c6/4 | b5/2 d6/2', B(64), .55)
    L['solo'] = mel('c3/2 g3/1 ab3/1 | f3/3 eb3/.5 d3/.5 | c3/1 f3/1 ab3/2 | g3/3 f3/1 | f3/2 ab3/1 db4/1 | bb3/1 ab3/2 f3/1 | b3/2 g3/2 | b3/4', B(28), .8) + mel(MARCH, B(36), .75, -12)
    # --- stomp
    L['low'] = [(x.t, x.d, near(x.bass, 24), .8) for x in H.c]
    L['stabs'] = rhythm(H, 'X--...X--...X.X.', [('1', 36), ('5', 36), ('8', 36), ('10', 36)], .25, B(56), B(64), .95, 0) + rhythm(H, 'X..xx...X..xx...', [('1', 36), ('5', 36), ('8', 36)], .25, B(40), B(48), .75, 0) + rhythm(H, 'X--...X--...x.x.', [('1', 36), ('5', 36), ('8', 36)], .25, B(8), B(28), .85, 0) + rhythm(H, 'X--...X--...X.X.', [('1', 36), ('5', 36), ('8', 36), ('10', 36)], .25, B(48), B(56), .9, 0)
    L['cells'] = inn(osti(H, '1! 1, u1 1! 1, u1 1! 5', .25, 36, 0, vel=.7), (4, 28), (34, 72))
    L['vcells'] = inn(osti(H, '8! 5 8 10! 8 5 8! u5', .25, 48, 0, vel=.62), (20, 28), (40, 64))
    # --- kit
    K = Kit(c)
    K.bars(0, 8, kick_low='X.....x.....x...', war='X.....X.....X.x. X.....X...x.X.xx', plate='X...............|................')
    K.bars(8, 8, kick_low='X.....x.....x...', snare_big='........X.......', war='X.....X.....X.x. X..x..X..x..X.xx', plate='X...............|................', hat='....o.......o...', anvil='................|..............x.')
    K.bars(16, 12, kick_low='X.....X...x.x... X.....X.....X.x.', snare_big='........X.......', war='X..x..X..x..X.x. X..x..X..x..XxXx', plate='X...............|........x.......', hat='o.x.o.x.o.x.o.x.', anvil='......x.........|..............x.', tom_lo='..x..x....x..x..')
    K.bars(28, 6, war='X...............|........o.......', heart='X.....o.........', pipe='..........x.....|................')
    K.bars(34, 2, war='X.....X.....X... X..X..X.X.X.XXXX')
    K.bars(36, 4, kick_low='X...........x...', ghost='X..xx.x.X..xx.x. X..xx.x.X.xxxxxx', war='X.......x.......')
    K.bars(40, 8, kick_low='X.......X..x....', snare='X..xx.x.X..xx.x. X..xx.x.X.xxxxxx', war='X..x..x.X..x..x. X..x..x.X.x.XxXx', plate='X...............|................', anvil='....x.......x...')
    K.bars(56, 8, kick_low='X...x...X..xX.x. X...x...X.x.X.xx', snare_big='....X.......X...', war='X.xx.xX.X..x.xX. X.xx.xX.X.xxXxXx', plate='X.......X.......', hat_open='X...x...X...x...', anvil='..x...x...x...x.', tom_lo='..x..x....x..x..')
    K.bars(48, 8, kick_low='X..x..X...X.x... X..x..X...X.X.xx', snare_big='........X.......', snare='............o..o', war='X.xx.xX.xx.xX.xx', plate='X...............|........X.......', hat='o.x.o.x.o.x.o.x.', hat_open='....x.......x...', anvil='......x.......x.', tom_lo='..x..x....x..x..')
    K.bars(64, 8, kick_low='X.....x.....x...', war='X.....X.....X.x.', snare_big='........X.......', plate='X...............|................')
    K.add(boom=[(B(b), v) for b, v in ((0, 1), (4, .8), (8, 1), (12, .8), (16, 1), (20, .9), (24, .9), (28, .7), (40, .8), (44, .8), (48, 1), (52, 1), (56, 1), (60, 1), (64, .8), (68, .6))], crash=[(B(b), .8) for b in (56, 58, 60, 62)], impact=[(B(b), .8) for b in (12, 20, 52, 60)], chain=[(B(b) + 2.5, .8) for b in range(1, 72, 3)], hiss=[(B(b) + 1.5, .8) for b in range(0, 72, 4)])
    for b, k in ((7, 1), (15, 2), (23, 0), (27, 1), (47, 0), (55, 2), (63, 1), (71, 1)): K.fill(b, k, clear=False)
    K.bars(0, 72, 'base', heart='X.....o.....o...', plate='................|................|................|........x.......', tick='....x.......x...', vel=.9)
    c.kicks = K.kicks(); K.render({'war': 1.5, 'plate': 1})
    c.lead = L['theme'] + L['solo'] + L['tubas']
    L['vlns'] = dodge(L['vlns'], L['horns'], mind=.95)
    pv = dodge(flat(pads(H, 48, 70, 4, .6)), L['tubas'], L['horns'], L['vlns'], L['solo'])
    L['low'] = dodge(L['low'], L['tubas'], L['theme'], L['solo'])
    dyn = [(0, .4), (B(7.9), .7), (B(8), .5), (B(16), .65), (B(27.9), .85), (B(28), .35), (B(35.9), .55), (B(36), .4), (B(44), .7), (B(47.9), .9), (B(48), .92), (B(56), .97), (B(63.9), .97), (B(64), .7), (B(72), .4)]
    c.orch('low_str', 'basses', L['low'], -23, dyn, stem='base', hall=.25, hpf=28, lpf=2500)
    c.synth('sub_drone', 'bass_sus', L['low'], -26.5, stem='base', hall=.1, hpf=28, duck=5, prog=38, curve=[(a, (v - .6) * 2.5) for a, v in dyn])
    c.orch('cells', 'celli_spic', L['cells'], -24, None, stem='base', hall=.25, hpf=60, auto=[(0, 0), (B(28), 0), (B(48), 1), (B(72), 0)])
    c.orch('bass_cells', 'basses_spic', sh(L['cells'], 0, -12), -26, None, hall=.2, hpf=34)
    c.orch('vcells', 'violas_spic', L['vcells'], -25.5, None, hall=.25, hpf=140)
    c.orch('pad', 'strings', pv, -26.5, dyn, stem='base', hall=.45, hpf=110, lduck=1)
    c.orch('trem', 'trem_lo', [x for x in pv if x[2] < 62], -30, [(a, min(1, v * 1.1)) for a, v in dyn], stem='base', hall=.4, hpf=90)
    c.orch('solo', 'celli', L['solo'], -21.5, stem='base', hall=.5, hpf=60, legato=.08)
    c.orch('solo_bsn', 'bassoon', L['solo'], -26, stem='base', hall=.5, hpf=60, legato=.06)
    c.orch('tubas', 'tuba', L['tubas'], -19.5, hall=.32, hpf=32, legato=.05)
    c.orch('tubas_oct', 'bones', sh(L['tubas'], 0, 12), -20, hall=.32, hpf=60, legato=.05, check=False)
    c.synth('tubas_braam', 'braam', L['tubas'], -24, hall=.35, hpf=34, check=False, prog=87)
    c.orch('bones_theme', 'bones', L['theme'], -18.5, hall=.34, hpf=60, legato=.06)
    c.orch('horns', 'horns', L['horns'], -18.5, hall=.38, hpf=90, legato=.06)
    c.orch('tpt', 'trumpets', L['tpt'], -22, hall=.35, hpf=200, legato=.04)
    c.orch('vlns', 'violins', L['vlns'], -22.5, hall=.38, hpf=200, legato=.06)
    c.orch('stabs', 'stabs', L['stabs'], -22, None, hall=.3, hpf=45, lduck=1.5, gate=1)
    c.synth('bass', 'bass_drive', inn(osti(H, 'b! - . . . . b! - . . . . b! . b .', .25, 24, vel=.9, gate=1), (8, 28), (40, 72)), -16.8, hall=.04, duck=6, hpf=30, prog=38, over=dict(cut=200, drv=2.4, det=20), curve=[(0, 0), (B(16), .4), (B(48), .9), (B(72), 0)])
    c.chugs('chug', inn(rhythm(H, 'X.....X.....X.x.', [('1', 24)], .25, 0, None, .9, 0), (16, 28), (48, 64)), -25, hall=.12, hpf=70, lduck=2)
    c.synth('braam', 'braam', [(B(b), 3.5, near(H.at(B(b)).bass, 24), .95) for b in (0, 4, 6, 8, 12, 16, 48, 52, 56, 60, 64)], -21.5, hall=.4, hpf=30, check=False, prog=87)
    c.drums('taiko', 'taiko', [(b, v) for b, v in grid('X..x..X..x..X.x. X..x..X.xx..XxXx', 0, rep=36) if b < B(28) or b >= B(40)], [43, 40, 45, 38], -19.5, hall=.35, hpf=32)
    tm = sorted([(B(b), .95) for b in range(0, 72, 2)] + roll(B(27), B(28), .25, .2, .9) + roll(B(47), B(48), .25, .2, 1) + roll(B(15), B(16), .25, .2, .8))
    c.drums('timp', 'timp', tm, [near(H.at(t + 1e-3).root, 36) for t, _ in tm], -23.5, hall=.35, hpf=36)
    c.orch('choir', 'choir', dodge(flat(pads(H, 55, 74, 4, .8, a=B(48), b=B(66))) + flat(pads(H, 50, 65, 3, .5, a=B(28), b=B(48))), L['horns'], L['vlns'], L['solo']), -24, [(0, .5), (B(28), .35), (B(35.9), .8), (B(48), .95), (B(64), .7), (B(72), .3)], hall=.5, hpf=180)
    transitions(c, [(0, 0, .8), (8, 2, .9), (16, 2, 1), (28, 0, .9), (40, 1, .7), (48, 4, 1), (56, 1, 1), (64, 0, .8), (72, 1, 0)], lvl=-23)
    texture(c, lvl=-32, rate=7)
    return c
