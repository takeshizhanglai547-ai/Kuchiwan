"""13人の顔立ち・肌・髪色。specs.py から H=Human(macro, FC.targets(id)), S=FC.skin(id) で使う。
顔ターゲットは MakeHuman(CC0)。photo は CC0 の肌写真（skinparts.PHOTO のキー: 比率）。"""
import hair as HR

def T(s): return [(a, float(b)) for a, b in (q.split(':') for q in s.split())]
# 全員の左右差（弱い順に人ごとに変える）
FACE = dict(
    # ふてぶてしく格好いい82歳: 角ばった頬骨、垂れた上まぶた、鷲気味の鼻、への字を片側だけ上げた口、締まったあご
    ume='head/head-age-incr:.85 head/head-diamond:.35 head/head-round:.35 cheek/{lr}-cheek-bones-incr:.75 cheek/{lr}-cheek-volume-incr:.25 cheek/{lr}-cheek-trans-down:.5 eyes/{lr}-eye-bag-incr:.7 eyes/{lr}-eye-bag-out:.3 eyes/{lr}-eye-eyefold-down:.6 eyes/{lr}-eye-eyefold-convex:.4 eyes/{lr}-eye-corner2-down:.25 eyes/{lr}-eye-height2-incr:.45 eyes/{lr}-eye-scale-incr:.4 mouth/mouth-laugh-lines-in:.8 mouth/mouth-upperlip-volume-decr:.5 mouth/mouth-lowerlip-volume-decr:.2 mouth/mouth-scale-horiz-incr:.35 mouth/mouth-angles-up:.5 nose/nose-hump-incr:.15 nose/nose-scale-depth-incr:.05 nose/nose-width2-incr:.35 nose/nose-point-down:.0 nose/nose-flaring-incr:.3 nose/nose-scale-vert-decr:.45 chin/chin-prominent-incr:.55 chin/chin-width-incr:.25 chin/chin-jaw-drop-incr:.1 chin/chin-height-decr:.2 neck/neck-double-incr:.25 ears/{lr}-ear-lobe-incr:.3 ears/{lr}-ear-scale-incr:.2 eyebrows/eyebrows-angle-down:.4 forehead/forehead-temple-decr:.4 asym/asym-mouth-1-l:.5 asym/asym-brown-1-r:.5 asym/asym-eye-3-l:.25 asym/asym-nose-1-r:.2 asym/asym-cheek-1-l:.3 hands/{lr}-hand-scale-incr:.35',
    # 丸く張った頬、大きな口、団子鼻
    kiyo='head/head-age-incr:.5 head/head-round:.75 head/head-fat-incr:.45 cheek/{lr}-cheek-volume-incr:.75 cheek/{lr}-cheek-trans-down:.35 eyes/{lr}-eye-bag-incr:.45 eyes/{lr}-eye-height2-incr:.55 eyes/{lr}-eye-scale-incr:.35 eyes/{lr}-eye-corner2-up:.35 eyes/{lr}-eye-eyefold-angle-up:.4 mouth/mouth-laugh-lines-in:.4 mouth/mouth-scale-horiz-incr:.75 mouth/mouth-scale-vert-incr:.35 mouth/mouth-lowerlip-volume-incr:.45 mouth/mouth-angles-up:.95 mouth/mouth-cupidsbow-incr:.3 nose/nose-width2-incr:.55 nose/nose-point-width-incr:.7 nose/nose-volume-incr:.4 nose/nose-scale-vert-decr:.45 nose/nose-point-up:.25 neck/neck-double-incr:.9 chin/chin-width-incr:.35 chin/chin-height-decr:.35 eyebrows/eyebrows-angle-up:.3 asym/asym-mouth-2-r:.3 asym/asym-eye-2-l:.2 asym/asym-cheek-2-r:.25 ears/{lr}-ear-scale-decr:.2',
    # 痩せて頬のこけた、耳と鼻の大きい老爺
    jiji='head/head-age-incr:.95 head/head-rectangular:.5 head/head-scale-horiz-decr:.45 cheek/{lr}-cheek-inner-decr:.9 cheek/{lr}-cheek-volume-decr:.7 cheek/{lr}-cheek-bones-incr:.6 eyes/{lr}-eye-bag-incr:.75 eyes/{lr}-eye-eyefold-down:.7 eyes/{lr}-eye-push1-in:.4 eyes/{lr}-eye-corner2-down:.5 nose/nose-scale-depth-incr:.22 nose/nose-hump-incr:.5 nose/nose-scale-vert-incr:.2 nose/nose-point-down:.25 nose/nose-width2-incr:.45 mouth/mouth-laugh-lines-in:.9 mouth/mouth-upperlip-volume-decr:.7 mouth/mouth-lowerlip-volume-decr:.5 mouth/mouth-trans-backward:.35 chin/chin-prognathism-incr:.35 chin/chin-jaw-drop-incr:.4 ears/{lr}-ear-scale-incr:.55 ears/{lr}-ear-lobe-incr:.6 ears/{lr}-ear-wing-incr:.4 neck/neck-scale-horiz-decr:.3 asym/asym-jaw-1-l:.35 asym/asym-nose-2-r:.35 asym/asym-eye-4-r:.3',
    # 小さく丸い顔、口をすぼめた梅干し顔
    baba='head/head-age-incr:1.0 head/head-oval:.5 head/head-scale-vert-decr:.35 cheek/{lr}-cheek-bones-incr:.35 cheek/{lr}-cheek-inner-decr:.6 cheek/{lr}-cheek-trans-down:.7 eyes/{lr}-eye-bag-incr:.6 eyes/{lr}-eye-corner2-down:.85 eyes/{lr}-eye-eyefold-down:.8 eyes/{lr}-eye-scale-decr:.15 nose/nose-scale-vert-decr:.5 nose/nose-point-width-incr:.5 nose/nose-scale-depth-decr:.3 nose/nose-flaring-incr:.35 mouth/mouth-scale-horiz-decr:.5 mouth/mouth-trans-backward:.55 mouth/mouth-upperlip-volume-decr:.7 mouth/mouth-laugh-lines-in:.8 mouth/mouth-angles-up:.3 chin/chin-prominent-incr:.65 chin/chin-prognathism-incr:.4 chin/chin-triangle:.35 chin/chin-height-decr:.4 ears/{lr}-ear-lobe-incr:.6 asym/asym-mouth-1-r:.4 asym/asym-cheek-2-l:.35 asym/asym-eye-6-l:.25',
    # 四角い赤ら顔、太い首、上を向いた広い鼻
    oyaji='head/head-square:.85 head/head-fat-incr:.45 neck/neck-double-incr:.8 cheek/{lr}-cheek-volume-incr:.45 cheek/{lr}-cheek-trans-down:.4 eyes/{lr}-eye-bag-incr:.55 eyes/{lr}-eye-scale-decr:.2 eyes/{lr}-eye-trans-in:.2 eyes/{lr}-eye-push1-in:.3 mouth/mouth-laugh-lines-in:.6 mouth/mouth-scale-horiz-incr:.45 mouth/mouth-lowerlip-volume-incr:.4 mouth/mouth-angles-down:.3 nose/nose-width2-incr:.7 nose/nose-volume-incr:.6 nose/nose-flaring-incr:.6 nose/nose-point-width-incr:.5 chin/chin-width-incr:.6 chin/chin-cleft-incr:.3 chin/chin-jaw-drop-incr:.3 forehead/forehead-trans-forward:.4 eyebrows/eyebrows-angle-down:.35 eyebrows/eyebrows-trans-down:.4 ears/{lr}-ear-scale-incr:.2 stomach/stomach-pregnant-incr:.35 asym/asym-nose-3-l:.35 asym/asym-jaw-2-r:.3 asym/asym-brown-2-l:.3',
    # 切れ長の目、面長で世話焼きの中年女性
    okami='head/head-oval:.65 head/head-scale-vert-incr:.2 cheek/{lr}-cheek-volume-incr:.25 cheek/{lr}-cheek-bones-incr:.35 eyes/{lr}-eye-bag-incr:.25 eyes/{lr}-eye-corner2-up:.4 eyes/{lr}-eye-height2-incr:.45 eyes/{lr}-eye-scale-incr:.25 eyes/{lr}-eye-eyefold-up:.3 mouth/mouth-laugh-lines-in:.4 mouth/mouth-angles-up:.35 mouth/mouth-upperlip-height-incr:.25 nose/nose-width2-decr:.2 nose/nose-scale-vert-incr:.2 nose/nose-hump-decr:.3 chin/chin-width-decr:.2 chin/chin-prominent-incr:.2 neck/neck-double-incr:.25 asym/asym-eye-1-r:.25 asym/asym-mouth-2-l:.25',
    # 細面、つり眉、やや受け口
    wakamono='head/head-invertedtriangular:.4 head/head-scale-horiz-decr:.35 cheek/{lr}-cheek-volume-decr:.5 cheek/{lr}-cheek-bones-incr:.35 eyes/{lr}-eye-corner2-up:.6 eyes/{lr}-eye-height2-incr:.35 eyes/{lr}-eye-scale-incr:.2 mouth/mouth-angles-down:.35 mouth/mouth-lowerlip-volume-incr:.5 mouth/mouth-upperlip-volume-incr:.25 nose/nose-width2-decr:.3 nose/nose-scale-depth-incr:.35 nose/nose-greek-incr:.3 chin/chin-triangle:.45 chin/chin-prognathism-incr:.25 chin/chin-width-decr:.3 eyebrows/eyebrows-angle-down:.4 ears/{lr}-ear-wing-incr:.35 asym/asym-mouth-1-l:.35 asym/asym-nose-1-l:.2',
    # 丸顔で目の大きい若い女性
    musume='head/head-oval:.35 head/head-round:.35 eyes/{lr}-eye-height2-incr:.5 eyes/{lr}-eye-height1-incr:.1 eyes/{lr}-eye-scale-incr:.4 eyes/{lr}-eye-eyefold-up:.3 mouth/mouth-angles-up:.6 mouth/mouth-scale-horiz-decr:.55 mouth/mouth-scale-vert-decr:.35 mouth/mouth-lowerlip-volume-incr:.1 mouth/mouth-cupidsbow-incr:.4 cheek/{lr}-cheek-volume-incr:.35 chin/chin-width-decr:.45 chin/chin-triangle:.2 nose/nose-width2-decr:.4 nose/nose-scale-vert-decr:.25 nose/nose-point-up:.3 nose/nose-point-width-decr:.2 asym/asym-eye-2-r:.15 asym/asym-mouth-2-l:.15',
    # 実直な角顔
    police='head/head-square:.5 head/head-rectangular:.3 cheek/{lr}-cheek-bones-incr:.3 eyebrows/eyebrows-angle-down:.35 mouth/mouth-angles-down:.3 mouth/mouth-upperlip-volume-decr:.2 nose/nose-scale-depth-incr:.4 nose/nose-greek-incr:.35 nose/nose-width1-incr:.3 chin/chin-prominent-incr:.45 chin/chin-bones-incr:.4 chin/chin-cleft-incr:.25 eyes/{lr}-eye-eyefold-down:.3 eyes/{lr}-eye-scale-incr:.1 ears/{lr}-ear-wing-incr:.3 asym/asym-nose-4-r:.25 asym/asym-brown-1-l:.25',
    # 頬骨の張った強面
    riot='head/head-diamond:.55 head/head-square:.35 cheek/{lr}-cheek-bones-incr:.85 cheek/{lr}-cheek-inner-decr:.5 eyebrows/eyebrows-angle-down:.5 eyebrows/eyebrows-trans-forward:.4 mouth/mouth-angles-down:.35 mouth/mouth-scale-horiz-incr:.35 nose/nose-width2-incr:.5 nose/nose-hump-incr:.35 nose/nose-flaring-incr:.3 chin/chin-prominent-incr:.4 chin/chin-width-incr:.5 eyes/{lr}-eye-scale-decr:.25 eyes/{lr}-eye-corner2-up:.4 asym/asym-nose-2-l:.4 asym/asym-jaw-1-r:.3',
    # 鷲鼻・高い額・薄い唇の資産家
    saionji='head/head-oval:.4 head/head-scale-vert-incr:.35 head/head-scale-horiz-decr:.3 forehead/forehead-scale-vert-incr:.4 eyebrows/eyebrows-angle-up:.5 eyebrows/eyebrows-trans-up:.3 nose/nose-scale-depth-incr:.85 nose/nose-hump-incr:.75 nose/nose-point-down:.5 nose/nose-width2-decr:.3 nose/nose-scale-vert-incr:.3 mouth/mouth-scale-horiz-decr:.15 mouth/mouth-angles-down:.45 mouth/mouth-upperlip-volume-decr:.6 mouth/mouth-lowerlip-volume-decr:.3 cheek/{lr}-cheek-bones-incr:.8 cheek/{lr}-cheek-inner-decr:.5 mouth/mouth-laugh-lines-in:.7 eyes/{lr}-eye-bag-incr:.55 eyes/{lr}-eye-corner2-up:.5 eyes/{lr}-eye-eyefold-down:.4 chin/chin-triangle:.35 chin/chin-prominent-incr:.35 asym/asym-brown-1-r:.5 asym/asym-mouth-1-r:.3',
    # 日焼けした肉体労働者
    worker='head/head-square:.65 head/head-trans-down:.0 nose/nose-width2-incr:.55 nose/nose-width1-incr:.4 nose/nose-scale-vert-decr:.2 cheek/{lr}-cheek-bones-incr:.65 cheek/{lr}-cheek-volume-decr:.3 chin/chin-width-incr:.55 chin/chin-bones-incr:.5 chin/chin-height-incr:.3 eyebrows/eyebrows-angle-down:.45 eyebrows/eyebrows-trans-down:.35 mouth/mouth-scale-horiz-incr:.5 mouth/mouth-lowerlip-volume-incr:.3 mouth/mouth-laugh-lines-in:.4 eyes/{lr}-eye-bag-incr:.3 eyes/{lr}-eye-push1-in:.35 eyes/{lr}-eye-scale-decr:.15 ears/{lr}-ear-scale-incr:.25 asym/asym-nose-3-r:.45 asym/asym-mouth-2-r:.3',
    # 小柄で頬のこけた騎手
    jockey='head/head-invertedtriangular:.5 head/head-scale-horiz-decr:.25 cheek/{lr}-cheek-inner-decr:.8 cheek/{lr}-cheek-volume-decr:.5 cheek/{lr}-cheek-bones-incr:.55 nose/nose-scale-depth-incr:.3 nose/nose-point-up:.25 nose/nose-width2-decr:.2 chin/chin-width-decr:.5 chin/chin-height-incr:.2 mouth/mouth-scale-horiz-incr:.25 mouth/mouth-upperlip-volume-decr:.3 eyes/{lr}-eye-height2-incr:.2 eyes/{lr}-eye-trans-out:.25 eyes/{lr}-eye-corner2-down:.35 ears/{lr}-ear-wing-incr:.6 ears/{lr}-ear-scale-incr:.3 asym/asym-eye-5-l:.3 asym/asym-mouth-1-l:.25',
)
ALT = dict(   # 群衆の顔ちがい(id1 モーフ)
    jiji='nose/nose-scale-horiz-incr:.8 cheek/{lr}-cheek-volume-incr:1.0 cheek/{lr}-cheek-inner-incr:.6 mouth/mouth-scale-horiz-incr:.6 chin/chin-width-incr:.8 eyes/{lr}-eye-trans-out:.4 head/head-round:.5 nose/nose-hump-decr:.6',
    baba='head/head-round:.9 cheek/{lr}-cheek-volume-incr:1.0 nose/nose-width2-incr:.8 mouth/mouth-scale-horiz-incr:.7 chin/chin-width-incr:.6 eyes/{lr}-eye-corner2-up:.6',
    oyaji='head/head-oval:.9 cheek/{lr}-cheek-volume-decr:.8 nose/nose-scale-depth-incr:.7 nose/nose-width2-decr:.7 mouth/mouth-scale-horiz-incr:.4 chin/chin-width-decr:.8 nose/nose-hump-incr:.6',
    okami='head/head-round:.9 cheek/{lr}-cheek-bones-incr:.6 cheek/{lr}-cheek-volume-incr:.7 nose/nose-scale-vert-decr:.6 nose/nose-width2-incr:.6 mouth/mouth-scale-horiz-incr:.4 eyes/{lr}-eye-corner2-down:.7',
    wakamono='head/head-square:.9 nose/nose-width2-incr:.8 cheek/{lr}-cheek-volume-incr:.8 mouth/mouth-scale-horiz-incr:.4 chin/chin-width-incr:.9 eyes/{lr}-eye-corner2-down:.6',
    musume='head/head-square:.5 head/head-scale-vert-incr:.4 cheek/{lr}-cheek-bones-incr:.7 cheek/{lr}-cheek-volume-decr:.4 nose/nose-width2-incr:.5 nose/nose-scale-vert-incr:.4 mouth/mouth-scale-horiz-incr:.5 eyes/{lr}-eye-corner2-down:.5',
    police='head/head-round:.9 cheek/{lr}-cheek-volume-incr:.9 nose/nose-width2-incr:.7 chin/chin-width-incr:.5 eyes/{lr}-eye-bag-incr:.6 mouth/mouth-laugh-lines-in:.7',
    riot='head/head-oval:.8 cheek/{lr}-cheek-volume-incr:.6 nose/nose-width2-decr:.6 mouth/mouth-scale-horiz-decr:.4',
    saionji='head/head-round:.7 cheek/{lr}-cheek-volume-incr:.9 nose/nose-width2-incr:.6 nose/nose-hump-decr:.5',
    worker='head/head-round:.8 cheek/{lr}-cheek-volume-incr:.8 nose/nose-scale-depth-incr:.5 mouth/mouth-laugh-lines-in:.8 chin/chin-height-decr:.4',
    jockey='head/head-square:.8 cheek/{lr}-cheek-volume-incr:.8 nose/nose-width2-incr:.7 chin/chin-width-incr:.5')
OF, OE, OA, ME, MA, YA, YM, MM, OM, OX, YE, OMC = 'of oe oa me ma ya ym mm om ox ye omc'.split()
SKIN = dict(
    ume=dict(photo={OF: .7, OE: .3}, tone='#c99a78', age=1.0, spots=.4, red=1.15, wr=1.0, brow='#6e665d', browk=1.3, browa=.95, browid=8, seed=3, lip='#a4625a', lipk=.45, lashk=.45, crk=.95, lentigo=[(-.66, 7.36, .062), (-.74, 7.20, .034), (-.60, 7.00, .040), (.70, 7.22, .052), (.62, 7.46, .030), (.55, 6.86, .034), (-.36, 7.86, .036), (.24, 7.93, .026), (.80, 6.92, .040), (-.82, 6.78, .046)], mole=[(.30, 6.44, .020)], iris='#3a2418', hair='#8d8882', hair2='#e6e2da', gray=.0, scalp='ume', hem=(-.10, .12), scalpc=.95, scalpcol='#c4bdb4'),
    kiyo=dict(photo={OE: .75, OF: .25}, tone='#c89a79', age=.85, spots=.35, red=1.1, wr=.8, brow='#4b3438', browk=.55, browa=.95, seed=8, lip='#9c2532', lipk=.88, lashk=.9, makeup=1., crk=.72, lentigo=[(.70, 7.18, .044), (.62, 7.02, .026), (-.72, 7.10, .040), (-.60, 7.42, .026), (-.78, 6.84, .034)], mole=[(.40, 6.72, .017)], lentk=.34, iris='#33211a', hair='#5b4672', hair2='#a591ba', gray=0, gloss=.5, scalp='normal', hem=(-.02, .10), browlen=.0046, browlift=.08, browhw=.00012),
    jiji=dict(photo={OX: .55, OM: .45}, tone='#ab7e5c', age=1.0, spots=.6, red=1.2, wr=1.15, brow='#8d877e', brow2='#d2ccc2', browk=1.1, browa=.55, browlen=.0085, browlift=.34, browct=210, hat=7.90, seed=5, lip='#8d5b4c', lipk=.35, lashk=.3, stubble=.5, beard='#a9a59e', iris='#3f2c20', hair='#8f8b84', hair2='#d9d6cf', gloss=.7, scalp='bald'),
    baba=dict(photo={OF: .45, OE: .55}, tone='#bd8c67', age=1.0, spots=.7, red=1.2, wr=1.25, brow='#8d867c', brow2='#b9b2a7', browk=.7, browa=.6, seed=14, lip='#94604f', lipk=.3, lashk=.3, iris='#3b281d', hair='#918d87', hair2='#d9d6d0', gray=.3, gloss=.4, scalp='normal'),
    oyaji=dict(photo={MM: .45, OX: .55}, tone='#b57f5b', age=.6, spots=.25, red=1.6, wr=.75, brow='#231c19', browk=1.35, browa=.95, seed=21, lip='#96594b', lipk=.45, lashk=.5, stubble=.75, beard='#35322f', iris='#2f1d14', hair='#1c1816', hair2='#4a423c', gray=.12, gloss=.7, scalp='recede'),
    okami=dict(photo={MA: .6, ME: .4}, tone='#d3a482', age=.42, spots=.1, red=1.0, wr=.55, brow='#36261f', browk=.8, browa=.85, seed=33, lip='#ad5a54', lipk=.65, lashk=.8, makeup=.35, iris='#33211a', hair='#241914', hair2='#65493a', scalp='normal'),
    wakamono=dict(photo={YM: .55, YA: .45}, tone='#cb9a76', age=.08, spots=0, red=1.05, wr=.15, brow='#1f1815', browk=1.05, browa=.9, seed=41, lip='#aa675a', lipk=.4, lashk=.6, stubble=.22, beard='#2e2a28', iris='#2c1c14', hair='#14100f', hair2='#463b34', scalp='low'),
    musume=dict(photo={YA: .6, YE: .4}, tone='#dcae90', age=.04, spots=0, red=1.1, wr=.08, brow='#3a2a22', browk=.75, browa=.8, seed=52, lip='#c4757a', lipk=.55, lashk=1.0, makeup=.35, iris='#3a261b', hair='#1f1613', hair2='#614838', scalp='normal'),
    police=dict(photo={MM: .7, YM: .3}, tone='#c08e6a', age=.32, spots=.03, red=1.1, wr=.45, brow='#1d1714', browk=1.25, browa=.95, seed=61, lip='#9c6256', lipk=.4, lashk=.5, stubble=.4, beard='#2c2a2a', iris='#2c1c14', hair='#12100f', hair2='#3a322e', gloss=.8, hat=8.02, scalp='male'),
    riot=dict(photo={MM: .8, OX: .2}, tone='#ba8763', age=.34, spots=.03, red=1.2, wr=.5, brow='#1b1512', browk=1.45, browa=.95, seed=62, lip='#96594d', lipk=.35, lashk=.5, stubble=.5, beard='#2a2828', iris='#2a1a12', hair='#12100f', hair2='#3a322e', hat=7.65, scalp='male'),
    saionji=dict(photo={OM: .6, OX: .4}, tone='#cc9e7c', age=.72, spots=.2, red=.9, wr=.85, brow='#4f4944', browk=1.1, browa=.95, seed=71, lip='#94584e', lipk=.4, lashk=.45, mustache='#8a857f', iris='#3b2a1e', hair='#7f7c79', hair2='#d8d5d0', scalp='recede'),
    worker=dict(photo={MM: .5, OX: .5}, tone='#9c6a45', age=.48, spots=.2, red=1.5, wr=.75, brow='#19130f', browk=1.2, browa=.95, seed=81, lip='#875143', lipk=.35, lashk=.5, stubble=.85, beard='#231f1d', iris='#27180f', hair='#120f0d', hair2='#3a302a', gloss=.6, hat=8.0, scalp='male'),
    jockey=dict(photo={YM: .5, MM: .5}, tone='#ba8763', age=.35, spots=.02, red=1.25, wr=.45, brow='#1f1815', browk=.95, browa=.9, seed=91, lip='#9a6052', lipk=.4, lashk=.5, stubble=.25, beard='#2e2a28', iris='#2e1d14', hair='#141110', hair2='#3c332d', gloss=.8, hat=8.0, scalp='male'),
)
def targets(n): return T(FACE[n])
def alt(n): return T(ALT[n])
def skin(n):
    S = dict(SKIN[n]); S['id'] = n; S['line'] = S['scalp']; S['scalp'] = HR.field(S['scalp']); return S

def hairset(H, S, hero=False):
    """髪型。戻り: 髪カード(dict, grp='hair') と遠景用 Part"""
    import skinparts as SP
    n = S['id']; far = []; R = {}
    if n == 'ume': c, far, tie = HR.updo(H, S, (0, 8.08, -.50), .034, True, squash=.86); far += _tie(H, tie, .034)
    elif n == 'kiyo': c, far = HR.perm(H, S, .029, True, n=510, rho=.0077, top=.15, w=.0098)
    elif n == 'baba': c, far = HR.perm(H, S, .018, False, n=480, rho=.0076, w=.0122)
    elif n == 'okami': c, far, tie = HR.updo(H, S, (0, 7.42, -.62), .030, False, squash=.8, nbun=26, wisps=45, side=0)
    elif n == 'musume': c, far = HR.longbob(H, S, n=265, bangs=96)
    elif n == 'jiji': c, far = HR.crop(H, S, n=430, L=(.020, .034), w=.0125, far=.004)
    elif n == 'oyaji': c, far = HR.crop(H, S, n=820, L=(.012, .018), sideL=(.012, .017), stand=.75, w=.0080, h=(.001, .0035), lift=.30, far=.005, messy=.16)
    elif n == 'wakamono': c, far = HR.crop(H, S, n=430, L=(.042, .064), sideL=(.030, .046), lift=.42, fwd=.5, w=.0145, h=(.003, .012), fringe_=52, messy=.30, far=.012)
    elif n == 'saionji': c, far = HR.crop(H, S, n=420, L=(.060, .085), sideL=(.034, .050), lift=.12, back=1., w=.0145, h=(.002, .0085), messy=.07, far=.010, side=.9); c += HR.tuft(H, S, 60, S['mustache'])
    elif n == 'riot': c, far = [], []
    else: c, far = HR.crop(H, S, n=740, L=(.013, .021), w=.0076, h=(.0008, .0030), lift=.25, far=.004)
    return [dict(q, grp='hair') for q in c] + far
def _tie(H, t, rb):
    import props as PR, paint as PT
    B, ax, C = t; p = PR.torus(C - ax * rb * .62, ax, rb * .74, .0062, nu=26, nv=8, wob=.16, paint=lambda x, V: dict(col=PT.C(V.get('trim', '#b5432b')) * (.8 + .25 * PT.noise(x.P, 260, 2) + .12 * PT.noise(x.P, 900, 3))[:, None] * (PT.np.clip(x.ao, .3, 1) ** .6)[:, None], rough=.85, skin=0, h=PT.noise(x.P, 500, 3) * 2e-4), lod=(400, 0), density=.06); p.grp = 'head'; return [p]
def setalt(H, S):
    """群衆の顔ちがいを id1 モーフとして全部品（目・歯・まつげも）に効かせる。髪と帽子に隠れる所は動かさない"""
    import mh, numpy as np
    n = S['id']
    if n not in ALT: return
    w = mh.morph(alt(n), np.zeros_like(H.V)) * H.k; b = H.Pb; f = S['scalp'](b); f = np.where(b[:, 1] > 6.2, f, -1); k = HR.ss(.02, -.25, f) * HR.ss(8.15, 7.7, b[:, 1]) * HR.ss(5.4, 6.1, b[:, 1]); k[13380:] = np.where(b[13380:, 1] > 6.2, 1, 0); H.morphs['id1'] = w * k[:, None]
