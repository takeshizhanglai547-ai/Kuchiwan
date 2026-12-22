"""ACT 4 - CINDERHOUND, phase 1. 156 BPM duel, D minor -> F minor -> G minor. The theme at a gallop over a chugging
low end; a call-and-response through minor thirds (Dm / Fm / Abm) between the rival's synth and the brass."""
from collections import defaultdict
from engine import Cue
from kit import Kit, transitions, texture
from motif import theme_h, counter, wake
from theory import *

SEC = [('draw', 0), ('theme', 4), ('theme2', 12), ('chase', 20), ('duel', 28), ('ash', 36), ('build', 44), ('theme Fm', 48), ('theme Gm', 56), ('turn', 64)]
RIDE = 'd4/1.5! a4/.5 bb4/1.5! a4/.5 | g4/2 g4/.5 a4/.5 bb4/.5 a4/.5 | f4/1.5! c5/.5 d5/1.5! c5/.5 | bb4/2 bb4/.5 c5/.5 c5/.5 e5/.5 | d5/1.5! f5/.5 eb5/1.5! d5/.5 | c5/1.5 d5/.5 a4/1.5 c5/.5 | bb4/1 a4/.5 bb4/.5 g4/1 eb4/1'
R1, R2 = 'd4/1.5 e4/.5 c#4/2!', 'd4/3! r/1'


def ride(at, tr=0, vel=.85, end=R2): return mel(RIDE + ' | ' + end, at, vel, tr)


CALL = 'd5/.75! a5/.25 bb5/.5 a5/.5 g5/.5 f5/.5 e5/.5 f5/.5 | d5/.75 f5/.25 a5/1 d6/2!'
GAL = 'X.xxX.xxX.xxX.xx'


def build():
    c = Cue('act4', 156, 72, (2, 'D minor'), seed=44, title='CINDERHOUND'); B = lambda n: n * 4
    c.sections = [(n, B(b)) for n, b in SEC]
    c.watch = ('horns', 'lead', 'violins_cm', 'kick', 'bass', 'ash_solo')
    c.arc = [(0, -1), (B(4), 0), (B(12), .6), (B(20), .3), (B(28), 0), (B(35.9), .5), (B(36), -4), (B(43), -2.5), (B(44), -2), (B(47.9), .8), (B(48), 1.8), (B(56), 2.3), (B(63.9), 2.3), (B(64), .5), (B(72), -1)]
    H = Harmony('Dm | Dm | Eb | A') + theme_h(end=1) + theme_h(end=2) + Harmony('Bb | C | Dm | F | Gm | Bb | Eb | A | Dm | Dm | Fm | Fm | Abm | Abm | Bb | A | Bb | F/A | Gm | Dm/F | Eb | Bb/D | Cm | A | Bb | C | Db | C')
    H = H + theme_h(tr=3, own='A B') + theme_h(tr=5, end=2) + Harmony('Gm | F | Eb | Dm | Bb | C | Eb | A')
    c.H = H; assert H.t1 == c.beats, H.t1
    L = defaultdict(list); inn = lambda n, *sp: [x for x in n if any(B(a) <= x[0] < B(b) for a, b in sp)]
    HOT = [(4, 36), (48, 72)]
    # --- riff: unison strings / chug / bass
    riff = 'd3/.5! d3/.25 d3/.25 a3/.5! d3/.5 bb3/.5! a3/.5 g3/.5 eb3/.5 | d3/.5! d3/.25 d3/.25 a3/.5! d3/.5 g3/.5! f3/.5 eb3/.5 c3/.5 | eb3/.5! eb3/.25 eb3/.25 bb3/.5! eb3/.5 c4/.5! bb3/.5 g3/.5 eb3/.5 | a2/.5! a2/.25 a2/.25 e3/.5! a2/.5 c#3/.5! e3/.5 g3/.5 a3/.5'
    L['riff'] = mel(riff, 0, .85)
    L['celli'] = inn(osti(H, '1! . 1 1 5! . 1 1 u5! . 5 5 3! . 1 1', .25, 38, 2, vel=.7), (4, 36), (44, 72))
    L['vln16'] = inn(osti(H, '8! 5 8 10 12 10 8 5 8! 5 8 10 12 u12 12 10', .25, 57, 2, vel=.62), (12, 20), (48, 64)) + inn(osti(H, '15! 12 10 8 u8 10 12 10 15! 12 u12 12 10 8 u8 8', .25, 50, 2, vel=.7), (20, 28)) + inn(osti(H, '8! 8 5 8 10! 8 5 8', .25, 57, 2, vel=.6), (44, 48))
    L['horns'] = ride(B(4), 0, .84, R1) + ride(B(12), 0, .88) + mel('d5/1.5 bb4/.5 f4/2 | e4/1.5 g4/.5 c5/2 | d5/1.5 a4/.5 f4/2 | c5/1.5 a4/.5 f4/2 | bb4/1.5 g4/.5 d5/2 | f5/1.5 d5/.5 bb4/2 | g4/2 bb4/1 eb5/1 | c#5/2 e5/2', B(20), .8) + sh(mel(CALL, B(30), .9), 0, -9) + mel('bb4/.75! f5/.25 d5/.5 bb4/.5 f4/2 | a4/.75! e5/.25 c#5/.5 a4/.5 e5/2!', B(34), .9) + ride(B(48), 3, .93, 'e4/2 d#4/2!') + ride(B(56), 5, .98) + mel('bb4/3 g4/1 | a4/3 f4/1 | g4/3 bb4/1 | a4/3 f4/1 | d4/1.5 f4/.5 bb4/2 | c5/1.5 g4/.5 e4/2 | eb4/1.5 bb4/.5 g4/2 | e4/2 c#4/2', B(64), .8)
    L['tpt'] = ride(B(12), 0, .8) + sh(mel(CALL, B(30), .85), 0, 3) + mel('bb4/.75! f5/.25 d5/.5 bb4/.5 f5/2 | a4/.75! e5/.25 c#5/.5 e5/.5 a5/2!', B(34), .85) + ride(B(48), 15, .85, 'e4/2 d#4/2!') + ride(B(56), 17 - 12, .9)
    L['lead'] = mel(CALL, B(28), .9) + sh(mel(CALL, B(32), .92), 0, 6) + mel('d6/2 bb5/2 | c#6/2 a5/2', B(34), .7) + ride(B(56), 17, .8)
    L['vcm'] = counter(B(12), 0, .74) + counter(B(48), 3, .8, own='c5/2 b4/2') + counter(B(56), 5, .86) + mel('d6/2 bb5/2 | c6/2 a5/2 | bb5/2 g5/2 | a5/2 f5/2 | f5/4 | g5/4 | g5/2 eb5/2 | e5/4', B(64), .68)
    ash = mel('d5/3 f5/1 | c5/3 a4/1 | bb4/2 d5/1.5 c5/.5 | a4/4 | g4/1.5 bb4/.5 eb5/2 | d5/3 f5/1 | eb5/2 d5/1 c5/1 | c#5/2 e5/2', B(36), .72)
    L['ash'] = ash
    L['glass'] = wake(0, 74, 1, .6, (1.5, .5, 2, 2)) + mel('d5/1.5 a5/.5 bb5/2 | g5/4 | r/4 | r/4 | d6/1.5 f6/.5 eb6/2 | c6/2 a5/2 | bb5/2 g5/2 | d5/2 c#5/2', B(4), .55) + mel('d5/1.5 a5/.5 bb5/2 | g5/4 | r/4 | r/4 | d6/1.5 f6/.5 eb6/2 | c6/2 a5/2 | bb5/2 g5/2 | d5/4', B(12), .55) + mel('d6/2 bb5/2 | c6/2 g5/2 | a5/4 | c6/2 a5/2 | bb5/2 g5/2 | f5/4 | g5/2 bb5/2 | a5/4', B(20), .55) + mel('f5/1.5 c6/.5 db6/2 | bb5/4', B(48), .6) + mel('g5/1.5 d6/.5 eb6/2 | c6/4', B(56), .6) + mel('bb5/4 | a5/4 | g5/4 | f5/4 | d5/4 | e5/4 | g5/4 | e5/4', B(64), .5)
    L['stabs'] = rhythm(H, 'X..X..X...x.x...', [('1', 38), ('5', 38), ('8', 38), ('10', 38)], .25, B(12), B(28), .8) + rhythm(H, 'X..X..X...x.x...', [('1', 38), ('5', 38), ('8', 38), ('10', 38)], .25, B(48), B(64), .86) + rhythm(H, 'X..x..X.........', [('1', 38), ('5', 38), ('8', 38)], .25, B(28), B(36), .85) + rhythm(H, 'X.......X.......', [('1', 38), ('5', 38), ('8', 38)], .25, 0, B(4), .9)
    # --- kit
    K = Kit(c)
    K.bars(0, 4, kick='X.xxX...X.x.X... X.xxX...X...X.X.', snare_big='....X.......X...', war='X.....X.X.....X.')
    for a, n in ((4, 8), (20, 8)): K.bars(a, n, kick='X..xX..xX..xX..x X..xX..xX.xxX.xx', snare='....X.......X...', ghost='..o....o.o....o.', hat='x.o.x.o.x.o.x.o.', war='X.......X.......')
    for a, n in ((12, 8), (48, 16)): K.bars(a, n, kick='X.xxX.xxX.xxX.xx X.xxX.xxX.xxXxxx', snare='....X.......X...', ghost='..o..o.o.o...o.o', hat='xoxoxoxoxoxoxoxo', hat_open='..x...x...x...x.', war='X..X..X...X..X..', anvil='..............x.|......x.........')
    K.bars(28, 8, kick='X..X..X...X.X... X..X..X...X.XXXX', snare='............X...|....X.......X.xx', hat='x.x.x.x.x.x.x.x.', war='X..X..X.........', anvil='X...............|................')
    K.bars(36, 8, war='X...............|................', heart='X.......o.......')
    K.bars(44, 4, kick='X...X...X...X...', war='X.X.X.X.X.X.X.X.'); K.add(snare=roll(B(44), B(48), .25, .15, 1))
    K.bars(64, 8, kick='X..xX..xX..xX..x', snare='....X.......X...', hat='x.o.x.o.x.o.x.o.', war='X..X..X.........')
    for b, k in ((3, 1), (11, 0), (19, 2), (27, 1), (35, 2), (55, 0), (63, 1), (71, 2)): K.fill(b, k)
    K.bars(0, 72, 'base', heart='X.......X.......', tick='x.o.o.x.o.x.o.o.', vel=.8)
    c.kicks = K.kicks(); K.render({'kick': .5, 'snare': .5})
    c.lead = L['horns'] + ash + [n for n in L['lead'] if n[0] < B(36)]
    L['vcm'] = dodge(L['vcm'], L['horns'], mind=.95)
    pv = dodge(flat(pads(H, 50, 74, 4, .6)), L['horns'], L['vcm'], L['ash'], L['glass'], L['lead'])
    dyn = [(0, .5), (B(4), .6), (B(20), .7), (B(35.9), .75), (B(36), .45), (B(43), .65), (B(47.9), .95), (B(48), .8), (B(63.9), .95), (B(64), .65), (B(72), .5)]
    c.orch('riff', 'celli_spic', L['riff'], -20, None, hall=.2, hpf=70)
    c.orch('riff_lo', 'basses_spic', sh(L['riff'], 0, -12), -22, None, hall=.15, hpf=36, check=False)
    c.orch('celli', 'celli_spic', L['celli'], -23.5, None, stem='base', hall=.18, hpf=70, eq=[('peak', 2600, 2.5, .8)], duck=1.5)
    c.synth('pulse', 'bass_pulse', inn(osti(H, 'b! . b b b . b b b! . b b b . B .', .25, 26, vel=.7), (0, 36), (44, 72)), -24, stem='base', hall=.02, duck=5, prog=38, curve=[(0, -.5), (B(36), .5), (B(44), -.8), (B(48), .8), (B(72), -.4)])
    c.chugs('chug', inn(rhythm(H, GAL, [('1', 26)], .25, 0, None, .85), (0, 36), (48, 72)), -22.5, hall=.06, hpf=75, lduck=1.5, duck=2, eq=[('peak', 1900, -2, .9)])
    c.synth('bass', 'bass_drive', inn(osti(H, 'b! . b b b! . b b b! . b b b! . b B', .25, 26, vel=.85, gate=.85), (0, 36), (44, 72)), -20, hall=.02, duck=7, hpf=34, prog=38, curve=[(0, .2), (B(20), .6), (B(36), .6), (B(44), -1), (B(48), .9), (B(72), .2)])
    c.synth('bass_ash', 'bass_sus', [(x.t, x.d, near(x.bass, 26), .6) for x in H.c if B(36) <= x.t < B(44)], -25, stem='base', hall=.1, hpf=30, prog=38)
    c.orch('vln16', 'violins_spic', L['vln16'], -24.5, None, hall=.24, hpf=200, lduck=1)
    c.synth('seq', 'seq', inn(osti(H, '8 5 10 8 12 8 10 5', .25, 50, 2, vel=.6), (4, 36), (44, 64)), -29.5, hall=.28, hpf=300, duck=2, curve=[(0, -.5), (B(28), 1), (B(36), .5), (B(44), -1.2), (B(48), 1), (B(72), 0)])
    c.orch('horns', 'horns', L['horns'], -18, hall=.3, hpf=90, legato=.03)
    c.orch('horn_bones', 'bones', sh(inn(L['horns'], (4, 28), (48, 64)), 0, -12), -23, hall=.26, hpf=60, legato=.02, check=False)
    c.orch('tpt', 'trumpets', L['tpt'], -20.5, hall=.28, hpf=200, legato=.02)
    c.synth('lead', 'lead', L['lead'], -20.5, hall=.3, hpf=220)
    c.synth('lead_dbl', 'super', inn(sh(L['horns'], 0, 0, .8), (48, 64)), -25.5, hall=.3, hpf=200, check=False)
    c.orch('violins_cm', 'violins', L['vcm'], -21, hall=.32, hpf=220, legato=.04)
    c.orch('ash_solo', 'violas', L['ash'], -21, stem='base', hall=.5, hpf=160, legato=.08)
    c.orch('ash_horn', 'horns', sh(L['ash'], 0, -12, .8), -24, stem='base', hall=.5, hpf=90, legato=.08, check=False)
    c.orch('glass', 'glass', L['glass'], -26.5, None, stem='base', hall=.55, hpf=250)
    c.orch('stabs', 'stabs', L['stabs'], -21.5, None, hall=.24, hpf=60, lduck=2, gate=1)
    c.orch('strings_pad', 'strings', pv, -26, dyn, stem='base', hall=.36, hpf=130, lduck=1.5)
    c.synth('pad', 'pad', pv, -30, stem='base', hall=.4, hpf=180, duck=2, prog=89, curve=[(a, (v - .6) * 3) for a, v in dyn])
    c.orch('choir', 'choir', dodge(flat(pads(H, 55, 74, 4, .8, a=B(48), b=B(64)) ) + flat(pads(H, 57, 72, 3, .5, a=B(36), b=B(48))), L['horns'], L['vcm'], L['ash'], L['lead']), -25, [(0, .4), (B(36), .35), (B(47.9), .9), (B(48), .85), (B(64), .8), (B(65), .4), (B(72), .4)], hall=.45, hpf=200)
    c.drums('taiko', 'taiko', [(b, v) for b, v in grid('X..X..X...X..X.. X..X..X...X.XXXX', 0, rep=36) if B(4) <= b < B(36) or b >= B(46)], [48, 45, 50, 43], -20.5, hall=.28, hpf=35)
    c.drums('timp', 'timp', [(B(b), .95) for b in (0, 4, 12, 20, 28, 48, 56, 64)] + roll(B(47), B(48), .25, .2, 1) + roll(B(43), B(44), .25, .15, .6), [45, 45, 45, 45, 45, 41, 43, 43], -24, hall=.3)
    transitions(c, [(0, 1, .8), (4, 1, 1), (12, 1, .8), (20, 0, .6), (28, 1, .9), (36, 0, 1), (48, 4, 1), (56, 1, 1), (64, 0, .7)])
    texture(c, lvl=-36)
    return c
