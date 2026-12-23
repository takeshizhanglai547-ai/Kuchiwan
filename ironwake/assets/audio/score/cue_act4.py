"""ACT 4 - CINDERHOUND, phase 1. 156 BPM duel, D minor -> F minor -> G minor, built like a song: verse (the theme at a
gallop, horns call / trumpets answer), second verse tutti, CHORUS (the LIFT, WAKE motif answering underneath), chase, a duel
through minor thirds (Dm / Fm / Abm), the chorus remembered in the ashes, build, verse a third up, double chorus."""
from collections import defaultdict
from engine import Cue
from kit import Kit, transitions, texture
from motif import theme_h, counter, wake, lift, lift_h, answer
from theory import *

SEC = [('draw', 0), ('verse', 4), ('verse 2', 12), ('LIFT', 20), ('chase', 28), ('duel', 36), ('ash', 44), ('build', 52), ('verse Fm', 56), ('LIFT Gm', 64), ('LIFT Gm 2', 72), ('turn', 80)]
RIDE = 'd4/1.5! a4/.5 bb4/1.5! a4/.5 | g4/2 g4/.5 a4/.5 bb4/.5 a4/.5 | f4/1.5! c5/.5 d5/1.5! c5/.5 | bb4/2 bb4/.5 c5/.5 c5/.5 e5/.5 | d5/1.5! f5/.5 eb5/1.5! d5/.5 | c5/1.5 d5/.5 a4/1.5 c5/.5 | bb4/1 a4/.5 bb4/.5 g4/1 eb4/1'
R1, R2 = 'd4/1.5 e4/.5 c#4/2!', 'd4/3! r/1'


def ride(at, tr=0, vel=.85, end=R2): return mel(RIDE + ' | ' + end, at, vel, tr)


CALL = 'd5/.75! a5/.25 bb5/.5 a5/.5 g5/.5 f5/.5 e5/.5 f5/.5 | d5/.75 f5/.25 a5/1 d6/2!'
GAL = 'X.xxX.xxX.xxX.xx'


def build():
    c = Cue('act4', 156, 88, (2, 'D minor'), seed=44, title='CINDERHOUND'); B = lambda n: n * 4
    c.sections = [(n, B(b)) for n, b in SEC]
    c.arrange(*[n for n, b in SEC]); c.split = True
    # the duel: the distorted string is the lead rhythm, close and bright, drums behind it
    c.trim = {'gtr': 9, 'drums': -3, 'bass': -1.5, 'pulse': -2, 'celli': -2, 'lead': 1, 'tpt': 1, 'horns': 1, 'choir': -2}
    c.hall = (.7, (2.3, 1.7, .9)); c.tilt = {40: -1.5, 90: -.5, 250: .5, 630: 1, 1250: 2, 2500: 2.5, 5000: 1.5, 12000: 0}
    c.watch = ('horns', 'lead', 'tpt', 'violins_cm', 'kick', 'bass', 'ash_solo')
    c.arc = [(0, -1.5), (B(4), -.8), (B(12), -.2), (B(19.9), -.2), (B(20), 1.6), (B(27.9), 1.6), (B(28), -.4), (B(36), -.6), (B(43.9), .2), (B(44), -4.5), (B(51), -3), (B(52), -2.5), (B(55.9), .3), (B(56), .6), (B(63.9), .8), (B(64), 2.2), (B(72), 2.6), (B(79.9), 2.6), (B(80), 0), (B(88), -1.5)]
    H = Harmony('Dm | Dm | Eb | A') + theme_h(end=1) + theme_h(end=2) + lift_h(0, 1) + Harmony('Dm | C | Bb | F | Gm | Bb | Eb | A | Dm | Dm | Fm | Fm | Abm | Abm | Bb | A') + lift_h(0, 1) + Harmony('Bb | C | Db | C')
    H = H + theme_h(tr=3, own='Bb D') + lift_h(5, 1) + lift_h(5, 2) + Harmony('Gm | F | Eb | Dm | Bb | C | Eb | A')
    c.H = H; assert H.t1 == c.beats, H.t1
    L = defaultdict(list); inn = lambda n, *sp: [x for x in n if any(B(a) <= x[0] < B(b) for a, b in sp)]
    mv = lambda n, bars: sh(n, B(bars))
    CH = [(20, 0, 1), (64, 5, 1), (72, 5, 2)]                 # choruses: bar, transposition, ending
    # --- riff: unison strings / chug / bass
    riff = 'd3/.5! d3/.25 d3/.25 a3/.5! d3/.5 bb3/.5! a3/.5 g3/.5 eb3/.5 | d3/.5! d3/.25 d3/.25 a3/.5! d3/.5 g3/.5! f3/.5 eb3/.5 c3/.5 | eb3/.5! eb3/.25 eb3/.25 bb3/.5! eb3/.5 c4/.5! bb3/.5 g3/.5 eb3/.5 | a2/.5! a2/.25 a2/.25 e3/.5! a2/.5 c#3/.5! e3/.5 g3/.5 a3/.5'
    L['riff'] = mel(riff, 0, .85)
    L['celli'] = inn(osti(H, '1! . 1 1 5! . 1 1 u5! . 5 5 3! . 1 1', .25, 38, 2, vel=.7), (4, 20), (28, 44), (52, 64), (80, 88)) + inn(osti(H, '1! 5 8 5 1! 5 8 5 1! 5 10 5 1! 5 8 5', .25, 38, 2, vel=.72), (20, 28), (64, 80))
    L['vln16'] = inn(osti(H, '8! 5 8 10 12 10 8 5 8! 5 8 10 12 u12 12 10', .25, 57, 2, vel=.62), (12, 20), (56, 64)) + inn(osti(H, '15! 12 10 8 u8 10 12 10 15! 12 u12 12 10 8 u8 8', .25, 50, 2, vel=.7), (28, 36)) + inn(osti(H, '8! 8 5 8 10! 8 5 8', .25, 57, 2, vel=.6), (52, 56)) + inn(osti(H, '8! 10 12 10 15! 12 10 12 8! 10 12 10 15! 12 10 8', .25, 50, 2, vel=.6), (20, 28), (64, 80))
    # --- verse: the horns ask (two bars), the trumpets answer, both close; second verse together
    v1 = ride(B(4), 0, .86, R1)
    L['horns'] = inn(v1, (4, 6), (8, 12)) + ride(B(12), 0, .88) + answer(B(20), 0, .84, 1) + mel('a4/1.5 f4/.5 d4/2 | g4/1.5 e4/.5 c4/2 | bb4/1.5 g4/.5 d5/2 | c5/1.5 a4/.5 f4/2 | bb4/1.5 g4/.5 d5/2 | f5/1.5 d5/.5 bb4/2 | g4/2 bb4/1 eb5/1 | c#5/2 e5/2', B(28), .8) + sh(mel(CALL, B(38), .9), 0, -9) + mel('bb4/.75! f5/.25 d5/.5 bb4/.5 f4/2 | a4/.75! e5/.25 c#5/.5 a4/.5 e5/2!', B(42), .9) + ride(B(56), 3, .93, 'g4/2 f#4/2!') + answer(B(64), 5, .92, 1) + lift(B(72), 5 - 12, .98) + mel('bb4/3 g4/1 | a4/3 f4/1 | g4/3 bb4/1 | a4/3 f4/1 | d4/1.5 f4/.5 bb4/2 | c5/1.5 g4/.5 e4/2 | eb4/1.5 bb4/.5 g4/2 | e4/2 c#4/2', B(80), .8)
    L['tpt'] = sh(inn(v1, (6, 8), (10, 12)), 0, 0) + ride(B(12), 0, .8) + lift(B(20), 0, .92, 1) + sh(mel(CALL, B(38), .85), 0, 3) + mel('bb4/.75! f5/.25 d5/.5 bb4/.5 f5/2 | a4/.75! e5/.25 c#5/.5 e5/.5 a5/2!', B(42), .85) + ride(B(56), 3, .86, 'g4/2 f#4/2!') + lift(B(64), 5 - 12, .95, 1) + lift(B(72), 5, .95)
    L['lead'] = lift(B(20), 0, .7, 1) + mel(CALL, B(36), .9) + sh(mel(CALL, B(40), .92), 0, 6) + mel('d6/2 bb5/2 | c#6/2 a5/2', B(42), .7) + lift(B(64), 5, .85, 1) + lift(B(72), 5, .9)
    desc = 'bb5/2 f5/2 | g5/2 c6/2 | a5/2 d6/2 | c6/2 a5/2 | bb5/2 d6/2 | g5/2 bb5/2 | a5/4 | a5/4'
    L['vcm'] = counter(B(12), 0, .74) + lift(B(20), 0, .8, 1) + counter(B(56), 3, .8, own='g5/2 a5/2') + lift(B(64), 5, .88, 1) + mel(desc, B(72), .9, 5) + mel('d6/2 bb5/2 | c6/2 a5/2 | bb5/2 g5/2 | a5/2 f5/2 | f5/4 | g5/4 | g5/2 eb5/2 | e5/4', B(80), .68)
    ash = lift(B(44), -12, .72, 1); L['ash'] = ash
    L['glass'] = wake(0, 74, 1, .6, (1.5, .5, 2, 2)) + mel('d5/1.5 a5/.5 bb5/2 | g5/4 | r/4 | r/4 | d6/1.5 f6/.5 eb6/2 | c6/2 a5/2 | bb5/2 g5/2 | d5/2 c#5/2', B(4), .55) + mel('d5/1.5 a5/.5 bb5/2 | g5/4 | r/4 | r/4 | d6/1.5 f6/.5 eb6/2 | c6/2 a5/2 | bb5/2 g5/2 | d5/4', B(12), .55) + lift(B(20), 0, .6, 1) + mel('a5/4 | g5/4 | d6/2 bb5/2 | c6/2 a5/2 | bb5/2 g5/2 | f5/4 | g5/2 bb5/2 | a5/4', B(28), .55) + answer(B(44), 12, .5, 1) + mel('f5/1.5 c6/.5 db6/2 | bb5/4', B(56), .6) + lift(B(64), 5, .6, 1) + lift(B(72), 5, .6) + mel('bb5/4 | a5/4 | g5/4 | f5/4 | d5/4 | e5/4 | g5/4 | e5/4', B(80), .5)
    ST = [('1', 38), ('5', 38), ('8', 38), ('10', 38)]
    L['stabs'] = rhythm(H, 'X..X..X...x.x...', ST, .25, B(12), B(20), .8) + rhythm(H, 'X.....X...x.....', ST, .25, B(20), B(28), .85) + rhythm(H, 'X..X..X...x.x...', ST, .25, B(28), B(36), .8) + rhythm(H, 'X..X..X...x.x...', ST, .25, B(56), B(64), .86) + rhythm(H, 'X.....X...x.X...', ST, .25, B(64), B(80), .9) + rhythm(H, 'X..x..X.........', ST[:3], .25, B(36), B(44), .85) + rhythm(H, 'X.......X.......', ST[:3], .25, 0, B(4), .9)
    # --- kit
    K = Kit(c)
    K.bars(0, 4, kick='X.xxX...X.x.X... X.xxX...X...X.X.', snare_big='....X.......X...', war='X.....X.X.....X.')
    for a, n in ((4, 8), (28, 8)): K.bars(a, n, kick='X..xX..xX..xX..x X..xX..xX.xxX.xx', snare='....X.......X...', ghost='..o....o.o....o.', hat='x.o.x.o.x.o.x.o.', war='X.......X.......')
    for a, n in ((12, 8), (56, 8)): K.bars(a, n, kick='X.xxX.xxX.xxX.xx X.xxX.xxX.xxXxxx', snare='....X.......X...', ghost='..o..o.o.o...o.o', hat='xoxoxoxoxoxoxoxo', hat_open='..x...x...x...x.', war='X..X..X...X..X..', anvil='..............x.|......x.........')
    # the chorus opens the drums up: straight four, crash quarters, snare on every backbeat with a push
    for a, n in ((20, 8), (64, 16)): K.bars(a, n, kick='X...X..xX...X.x. X...X..xX.x.X.xx', snare='....X.......X... ....X..x....X.xx', ghost='..o....o.o....o.', hat_open='X...x...X...x...', hat='..x...x...x...x.', war='X.....X.X.....X. X..X..X.X..X.XXX', plate='X...............|................', anvil='........x.......')
    K.add(crash=[(B(b), .9) for b in (20, 22, 24, 26, 64, 66, 68, 70, 72, 74, 76, 78, 80)])
    K.bars(36, 8, kick='X..X..X...X.X... X..X..X...X.XXXX', snare='............X...|....X.......X.xx', hat='x.x.x.x.x.x.x.x.', war='X..X..X.........', anvil='X...............|................')
    K.bars(44, 8, war='X...............|................', heart='X.......o.......')
    K.bars(52, 4, kick='X...X...X...X...', war='X.X.X.X.X.X.X.X.'); K.add(snare=roll(B(52), B(56), .25, .15, 1))
    K.bars(80, 8, kick='X..xX..xX..xX..x', snare='....X.......X...', hat='x.o.x.o.x.o.x.o.', war='X..X..X.........')
    for b, k in ((3, 1), (11, 0), (19, 2), (27, 1), (35, 0), (43, 2), (63, 2), (71, 0), (79, 1), (87, 0)): K.fill(b, k)
    K.bars(0, 88, 'base', heart='X.......X.......', tick='x.o.o.x.o.x.o.o.', vel=.8)
    c.kicks = K.kicks(); K.render({'kick': .5, 'snare': .5, 'crash': -1})
    c.lead = L['horns'] + ash + L['tpt'] + [n for n in L['lead'] if n[0] < B(44)]
    L['vcm'] = dodge(L['vcm'], L['horns'], L['tpt'], mind=.95)
    pv = dodge(flat(pads(H, 50, 74, 4, .6)), L['horns'], L['tpt'], L['vcm'], L['ash'], L['glass'], L['lead'])
    dyn = [(0, .5), (B(4), .6), (B(19.9), .75), (B(20), .85), (B(28), .7), (B(43.9), .75), (B(44), .45), (B(51), .65), (B(55.9), .95), (B(56), .75), (B(64), .9), (B(79.9), .98), (B(80), .65), (B(88), .5)]
    c.orch('riff', 'celli_spic', L['riff'], -20, None, hall=.2, hpf=70)
    c.orch('riff_lo', 'basses_spic', sh(L['riff'], 0, -12), -22, None, hall=.15, hpf=36, check=False)
    c.orch('celli', 'celli_spic', L['celli'], -23, None, stem='base', hall=.18, hpf=90, eq=[('peak', 2600, 2.5, .8), ('peak', 150, -2.5, .9)], duck=1.5)
    c.synth('pulse', 'bass_pulse', inn(osti(H, 'b! . b b b . b b b! . b b b . B .', .25, 26, vel=.7), (0, 44), (52, 88)), -25.5, stem='base', hall=.02, duck=5, prog=38, curve=[(0, -.5), (B(44), .5), (B(52), -.8), (B(56), .8), (B(88), -.4)])
    c.chugs('chug', inn(rhythm(H, GAL, [('1', 26)], .25, 0, None, .85), (0, 20), (28, 44), (56, 64), (80, 88)) + inn(rhythm(H, 'X-------X---x-x-', [('1', 26)], .25, 0, None, .85), (20, 28), (64, 80)), -23, hall=.06, hpf=105, lduck=1.5, duck=2, eq=[('peak', 1900, -2, .9), ('peak', 170, -3, .9)])
    c.synth('bass', 'bass_drive', inn(osti(H, 'b! . b b b! . b b b! . b b b! . b B', .25, 26, vel=.85, gate=.85), (0, 20), (28, 44), (52, 64), (80, 88)) + inn(osti(H, 'b! - b - b! - b b b! - b - b! - B b', .25, 26, vel=.9, gate=.95), (20, 28), (64, 80)), -17.8, hall=.02, duck=6, hpf=34, prog=38, eq=[('peak', 130, 1.5, .8), ('peak', 850, 3.5, .7)], curve=[(0, .3), (B(20), .7), (B(36), .6), (B(52), -1), (B(56), .8), (B(88), .3)])
    c.synth('bass_ash', 'bass_sus', [(x.t, x.d, near(x.bass, 26), .6) for x in H.c if B(44) <= x.t < B(52)], -25, stem='base', hall=.1, hpf=30, prog=38)
    c.orch('vln16', 'violins_spic', L['vln16'], -24.5, None, hall=.24, hpf=200, lduck=1.5)
    c.synth('seq', 'seq', inn(osti(H, '8 5 10 8 12 8 10 5', .25, 50, 2, vel=.6), (4, 44), (52, 80)), -30, hall=.28, hpf=300, duck=2, curve=[(0, -.5), (B(36), 1), (B(44), .5), (B(52), -1.2), (B(56), 1), (B(88), 0)])
    c.orch('horns', 'horns', L['horns'], -18, hall=.32, hpf=90, legato=.03)
    c.orch('horn_bones', 'bones', sh(inn(L['horns'], (4, 20), (28, 36), (56, 64)), 0, -12) + sh(inn(L['horns'], (20, 28), (64, 72)), 0, -12, .95), -22.5, hall=.26, hpf=60, legato=.02, check=False)
    c.orch('tpt', 'trumpets', L['tpt'], -18.5, hall=.3, hpf=180, legato=.03)
    c.synth('lead', 'lead', L['lead'], -21.5, hall=.3, hpf=220)
    c.synth('lead_dbl', 'super', inn(sh(L['horns'], 0, 0, .8), (56, 64)) + inn(sh(L['tpt'], 0, 0, .8), (20, 28), (64, 80)), -26, hall=.3, hpf=200, check=False)
    c.orch('violins_cm', 'violins', L['vcm'], -20, hall=.34, hpf=220, legato=.05)
    c.orch('ash_solo', 'celli', L['ash'], -20.5, stem='base', hall=.5, hpf=90, legato=.08)
    c.orch('ash_horn', 'horns', [n for n in L['ash'] if n[0] >= B(48)], -24, stem='base', hall=.5, hpf=90, legato=.08, check=False)
    c.orch('glass', 'glass', L['glass'], -26.5, None, stem='base', hall=.55, hpf=250, check=False)
    c.orch('harp_ash', 'harp', inn(osti(H, '1 5 8 10 12 10 8 5', .5, 38, 2, vel=.5), (44, 52)), -26, None, stem='base', hall=.5, hpf=80)
    c.orch('stabs', 'stabs', L['stabs'], -21.5, None, hall=.24, hpf=60, lduck=2, gate=1)
    c.orch('strings_pad', 'strings', pv, -25, dyn, stem='base', hall=.36, hpf=130, lduck=1.5)
    c.synth('pad', 'pad', pv, -30, stem='base', hall=.4, hpf=180, duck=2, prog=89, curve=[(a, (v - .6) * 3) for a, v in dyn])
    c.orch('choir', 'choir', dodge(flat(pads(H, 55, 74, 4, .8, a=B(20), b=B(28))) + flat(pads(H, 55, 74, 4, .85, a=B(64), b=B(80))) + flat(pads(H, 57, 72, 3, .5, a=B(44), b=B(56))), L['horns'], L['tpt'], L['vcm'], L['ash'], L['lead']), -24, [(0, .4), (B(20), .8), (B(28), .5), (B(44), .35), (B(55.9), .9), (B(64), .9), (B(80), .8), (B(81), .4), (B(88), .4)], hall=.45, hpf=200)
    c.drums('taiko', 'taiko', [(b, v) for b, v in grid('X..X..X...X..X.. X..X..X...X.XXXX', 0, rep=44) if B(4) <= b < B(44) or b >= B(54)], [48, 45, 50, 43], -20.5, hall=.28, hpf=35)
    tm = sorted([(B(b), .95) for b in (0, 4, 12, 20, 28, 36, 56, 64, 72, 80)] + roll(B(19), B(20), .25, .2, 1) + roll(B(55), B(56), .25, .2, 1) + roll(B(63), B(64), .25, .2, 1) + roll(B(51), B(52), .25, .15, .6))
    c.drums('timp', 'timp', tm, [near(H.at(t + 1e-3).root, 40) for t, _ in tm], -24, hall=.3)
    transitions(c, [(0, 0, .7), (4, 1, 1), (12, 1, .8), (20, 2, 1), (28, 0, .6), (36, 1, .9), (44, 0, 1), (56, 4, .9), (64, 2, 1), (72, 1, .9), (80, 0, .7)])
    texture(c, lvl=-36)
    return c
