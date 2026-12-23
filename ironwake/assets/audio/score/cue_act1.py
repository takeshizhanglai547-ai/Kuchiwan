"""ACT 1 - SLACK TIDE. 134 BPM, D minor -> F minor -> D minor. Patrol: a 7/8 ostinato (14 sixteenths) rolls
against the 4/4 kit and realigns every four bars; after four bars of approach the full theme enters twice
(14 s in), the undertow breathes, the build lands on the theme a minor third up."""
from collections import defaultdict
from engine import Cue
from kit import Kit, transitions, texture
from motif import theme, counter, theme_h, wake
from theory import *

SEC = [('approach', 0), ('calls', 8), ('theme', 16), ('theme2', 24), ('undertow', 32), ('build', 40), ('theme Fm', 48), ('ebb', 56)]


def build():
    c = Cue('act1', 134, 64, (2, 'D minor'), seed=11, title='SLACK TIDE'); B = lambda n: n * 4
    c.sections = [(n, B(b)) for n, b in SEC]
    c.arrange('approach', 'theme', 'theme2', 'undertow', 'build', 'theme Fm', 'ebb', 'calls'); c.split = True
    # the open-air act: running strings and horns, dry, little synth
    c.trim = {'drums': -2.5, 'seq': -3, 'pulse': -1.5, 'bass': -1.5, 'violas_ost': 2.5, 'celli_ost': 2, 'horns': 1.5, 'violins_cm': 1.5, 'choir': -1.5}
    c.hall = (.72, (2.2, 1.7, .8)); c.tilt = {40: -1, 100: -.5, 250: 1, 1000: 1, 2500: 1.5, 6300: 0, 12000: -1}
    H = Harmony('Dm | Dm | Bb | C | Dm | F | Eb | Asus4 A | Dm | Bb | Gm | A | Dm | Bb | Eb | C')
    H = H + theme_h(end=1) + theme_h(end=2) + Harmony('Gm | Eb | Cm | Ab | Gm | Eb | Db | C | Fm/C | C | Db | C | Bbm | C | Db Eb | Csus4 C')
    H = H + theme_h(tr=3) + Harmony('Db | Eb | Bbm | Gm | Eb | F | Gm | Asus4 A')
    c.H = H; assert H.t1 == c.beats, H.t1
    L = defaultdict(list)
    c.watch = ('horns', 'violins_cm', 'kick', 'bass', 'glass')
    c.arc = [(0, -3), (B(7), -1.5), (B(8), -.5), (B(16), .3), (B(24), .8), (B(31.9), 1), (B(32), -2.5), (B(40), -1.5), (B(47.5), .8), (B(48), 2), (B(55.9), 2), (B(56), .3), (B(64), -3)]
    # --- 7/8 ostinato: 4 x 14 sixteenths + 8 to close the four-bar phrase (motif tones 1 5 b6 on the accents)
    P7 = '1! 1, 5 1, u5! 5, 1 1! 1, 8 5, 1! 5, 3'; TAIL = '1! 5 u5! 5 8! 5 3 1'
    pat = ' '.join([P7] * 4 + [TAIL])
    L['celli'] = osti(H, pat, .25, 38, 2, cyc=64, vel=.62)
    L['violas'] = osti(H, pat, .25, 50, 2, B(8), B(32), cyc=64, vel=.6) + osti(H, pat, .25, 50, 2, B(44), B(60), cyc=64, vel=.66)
    L['basses'] = osti(H, 'b! . . . b . . b! . . b . . b . .', .25, 26, vel=.7, gate=1.2)
    c.kicks = []
    # --- drums
    K = Kit(c)
    K.bars(0, 8, kick='X.......x.....x. X.......x..x....', tom_lo='..x..x....x..x.. ..x..x....x.x.xx', hat='x.o.x.o.x.o.x.o.')
    K.bars(8, 8, kick='X.....x.X.....x. X.....x.X..x..x.', snare='....X.......X...', hat='x,o,x,o,x,o,x,oo', ghost='.......o.o.....o', war='X..X..X...X..X..')
    for a in (16, 48): K.bars(a, 8, kick='X..x..x.X..x..x. X..x..x.X.x...xx', snare='....X.......X...', ghost='..o....o.o....oo', hat='xoxoxoxoxoxoxoxo', war='X..X..X.........', anvil='......x......... ..............x.')
    K.bars(24, 8, kick='X..x..x.X..x..x. X.x...x.X.x..xxx', snare='....X.......X..o', ghost='..o....o.o....oo', hat='xoxoxoxoxoxoxoxo', hat_open='..............x.', war='X..X..X...X..X..', anvil='....x.......x...')
    K.bars(32, 8, heart='X..o............', war='X...............|................', pipe='........x.......|................')
    K.bars(40, 4, kick_low='X.......X.......', war='X..X..X.X..X..X.', tom_lo='....x.......x.xx')
    K.bars(44, 4, kick='X...X...X...X...', war='X..X..X.X..X..X.')
    K.add(snare=roll(B(44), B(48), .25, .15, .95))
    K.bars(56, 8, kick='X.....x.X.....x. X.....x.X..x..x.', snare='....X.......X...', hat='x.o.x.o.x.o.x.o.', war='X..X..X.........')
    for b, k in ((7, 0), (15, 1), (23, 0), (31, 2), (55, 1), (63, 2)): K.fill(b, k)
    # calm-side pulse of the port: ticks, soft heart
    K.bars(0, 64, 'base', tick='x.o.o.x.o.o.x.o. o.x.o.o.x.o.x.oo', heart='X.........x.....', vel=.8)
    c.kicks = K.kicks()
    K.render()
    # --- melody
    L['horns'] = wake(B(8), 50, 1, .82, (1.5, .5, 2, 3)) + wake(B(12), 53, 1, .85, (1.5, .5, 2, 3), (0, 7, 5, 2)) + theme(B(16), 0, .8, 1) + theme(B(24), 0, .86, 2) + theme(B(48), 3, .95, 2)
    L['trumpets'] = mel('r/4 | r/3 f4/.5 g4/.5 | bb4/3 a4/1 | r/1 a4/.5! g4/.5 a4/2 | r/4 | r/3 d5/.5 c5/.5 | bb4/2 g4/2 | c5/1.5 e5/.5 g5/2', B(8), .66) + mel('d5/3 a4/1 | d5/4', 0, .5) + sh(theme(B(24), 0, .78, 2), 0, 0) + sh(theme(B(48), 3, .9, 2), 0, 12)
    L['violins'] = counter(B(24), 0, .72) + counter(B(48), 3, .82) + mel('ab5/3 f5/1 | bb5/3 g5/1 | f5/2 db5/2 | d5/4 | eb5/3 bb4/1 | c5/3 a4/1 | bb4/2 d5/2 | d5/2 c#5/2', B(56), .66)
    L['bones'] = rhythm(H, 'X..x..x-....x...', [('1', 38), ('5', 38), ('8', 38)], .25, B(24), B(32), .8) + rhythm(H, 'X..x..x-....x...', [('1', 38), ('5', 38), ('8', 38)], .25, B(44), B(60), .82) + rhythm(H, 'X---------......', [('1', 38), ('5', 38)], .25, B(12), B(24), .7)
    c.lead = L['horns']
    # --- pads / harmony
    pv = pads(H, 50, 74, 4, .55)
    L['strings'] = flat(pv)
    # --- calm motif shards: glass + low piano, call and long answer
    L['glass'] = wake(B(2), 74, 2, .6, (1.5, .5, 1, 1), (0, 5, 3, 0)) + wake(B(8), 74, 1, .7, (1.5, .5, 2, 3)) + mel('r/4 | r/4 | g5/1.5 f5/.5 d5/2 | c5/4 | r/4 | c6/1 bb5/1 g5/2 | ab5/3 f5/1 | e5/4', B(32), .7) + sh(theme(B(16), 0, .5, 1), 0, 12) + mel('f5/3 db5/1 | eb5/4 | r/4 | d5/2 bb4/2 | r/4 | r/4 | d5/1.5 a5/.5 bb5/2 | a5/4', B(56), .55)
    L['piano'] = [(t, min(3.5, H.at(t).d), p, .55) for t, p in ((B(b), H.at(B(b)).bass + (24 if H.at(B(b)).bass > 6 else 36)) for b in range(0, 64, 2))]
    L['harpmot'] = mel('g3/1 d4/1 eb4/1 c4/1 | r/4', B(32), .7) + mel('c4/1 g4/1 ab4/1 f4/1 | r/4', B(34), .7) + mel('g3/1 d4/1 eb4/1 c4/1 | r/4', B(36), .72) + mel('f4/1 c5/1 db5/1 bb4/1 | c5/4', B(38), .74)

    amb = [(0, -3), (B(8), -1), (B(16), 0), (B(32), 0), (B(33), -2), (B(40), -2), (B(48), 0), (B(56), -1), (B(64), -3)]
    L['violins'] = dodge(L['violins'], L['horns'])
    L['strings'] = dodge(L['strings'], L['horns'], L['violins'], L['glass'], L['harpmot'], L['trumpets'])
    c.orch('celli_ost', 'celli_spic', L['celli'], -23, None, stem='base', hall=.16, auto=amb, hpf=60, duck=1.5, eq=[('peak', 2600, 2, .8)])
    c.orch('basses_ost', 'basses_spic', L['basses'], -25, None, stem='base', hall=.12, hpf=38, duck=2)
    c.orch('violas_ost', 'violas_spic', L['violas'], -26, None, hall=.2, hpf=120)
    c.synth('pulse', 'bass_pulse', bassline(H, 'b! b, b b, B b, b b,', .5, 26, vel=.75), -23, stem='base', hall=.02, duck=4, curve=[(0, -.6), (B(16), .3), (B(32), .3), (B(33), -.8), (B(48), .8), (B(56), .4), (B(64), -.6)], prog=38)
    c.synth('bass', 'bass_drive', [n for n in osti(H, 'b! . b b! . b b! . b b . b b! . b B', .25, 26, vel=.8, gate=.9) if not B(32) <= n[0] < B(44)], -17.8, hall=.02, duck=7, curve=[(0, -.8), (B(8), 0), (B(16), .5), (B(32), .3), (B(44), 0), (B(48), .9), (B(60), .3), (B(64), -.5)], prog=38, hpf=34)
    c.synth('seq', 'seq', osti(H, '8 . 5 8 . 12 8 . 5 . 8 10 . 8 5 .', .25, 50, a=B(16), b=B(32), vel=.6) + osti(H, '8 . 5 8 . 12 8 . 5 . 8 10 . 8 5 .', .25, 50, a=B(40), b=B(56), vel=.65), -28, hall=.25, hpf=250, curve=[(0, 0), (B(16), -.6), (B(32), 1), (B(40), -1), (B(48), 1.2), (B(56), .5), (B(64), 0)])
    c.orch('horns', 'horns', L['horns'], -18.5, hall=.34, hpf=90, legato=.04)
    c.orch('trumpets', 'trumpets', L['trumpets'], -21, hall=.3, hpf=180, legato=.02)
    c.orch('bones', 'bones', L['bones'], -21, hall=.24, hpf=60, lduck=1.5, gate=1)
    c.orch('violins_cm', 'violins', L['violins'], -22, hall=.32, hpf=200, legato=.05)
    c.synth('lead_dbl', 'super', theme(B(48), 3, .8, 2), -26, hall=.3, hpf=200)
    c.orch('strings_pad', 'strings', L['strings'], -26.5, [(0, .45), (B(8), .55), (B(16), .6), (B(30), .75), (B(32), .5), (B(40), .5), (B(48), .85), (B(56), .7), (B(64), .45)], stem='base', hall=.35, hpf=130, lduck=1.5)
    c.synth('pad', 'pad', L['strings'], -30, stem='base', hall=.4, hpf=180, curve=[(0, -.5), (B(16), .3), (B(32), -.4), (B(48), .8), (B(64), -.5)], prog=89, duck=2)
    c.orch('glass', 'glass', L['glass'], -26, None, stem='base', hall=.55, hpf=250)
    c.orch('piano_low', 'piano', L['piano'], -27, None, stem='base', hall=.35, hpf=40, lpf=5000)
    c.orch('harp_motif', 'harp', L['harpmot'], -26, None, stem='base', hall=.5, hpf=100)
    c.orch('choir', 'choir', dodge(flat(pads(H, 55, 74, 3, .7, a=B(48), b=B(60))), L['horns'], L['violins']), -26, hall=.45, hpf=200)
    c.drums('taiko', 'taiko', [(b, v) for b, v in grid('X..X..X...X..X.. X..X..X...X.X.XX', B(8), rep=12) if b < B(32)] + grid('X..X..X...X..X..', B(40), rep=20), [48, 45, 48, 43], -20.5, hall=.3, hpf=35)
    c.drums('timp', 'timp', [(t, v) for bar in (0, 8, 16, 24, 40, 48, 56) for t, v in roll(B(bar) - 2, B(bar), .25, .25, .8) if t >= 0] + [(B(b), .95) for b in (8, 16, 24, 48, 56)], [45], -24, hall=.3)
    transitions(c, [(8, 2, .7), (16, 2, 1), (24, 1, .7), (32, 0, .8), (48, 4, 1), (56, 1, .7), (64, 1, .5)])
    texture(c, lvl=-35)
    return c
