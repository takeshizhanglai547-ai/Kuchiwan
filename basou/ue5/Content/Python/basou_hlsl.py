# -*- coding: utf-8 -*-
"""地面・石垣・水の、画素ごとの計算（HLSL）。basou_mats.py が UE の Custom ノードへ入れる。

・座標は web版と同じ「m・Yが上・+Zが南」に直してから使う（入口で WP.xzy*0.01、出口で法線を .xzy で戻す）。
・海の波の式は Source/Basou/BasouWaves.h（＝ src/world/hydro.js）と同じ順・同じ定数。片方だけを直さないこと。
  tests/test_python.py の Hlsl が、この文字をそのまま C++ として組み立てて BasouWaves.h と突き合わせる。
・Nanite の面では隣の画素との差（ddx/ddy）が乱れることがあるので使わず、1画素が覆う広さを視線の向きから計算して絵の細かさを選ぶ。
・絵の読み取りは HLSL そのものの SampleGrad / SampleLevel / Load だけを使う（UE独自の関数名に頼らない）。
  Custom ノードでは、入力「X」に絵をつなぐと X と XSampler の2つが使える（公式文書の説明どおり）。
"""
import math

TAU = 6.283185307179586
SWELL = ((7.8, .27), (5.9, .12), (4.3, .075))
CHOP = ((-1.35, 9.5, .050), (-1.95, 5.9, .034), (-.72, 3.9, .021), (-2.5, 2.6, .012))


def num(v):
    return '%.7f' % v


def fill(code, **k):
    """@名前@ を数字に置き換える"""
    for a, b in k.items():
        code = code.replace('@%s@' % a, b if isinstance(b, str) else num(b))
    if '@' in code:
        raise ValueError('置き換えていない印が残っています: ' + code[code.index('@'):][:40])
    return code


# ── 1画素の広さ ──
FOOT = '''
float3 P = WP.xzy * .01, C = CamP.xzy * .01, N = normalize(NW.xzy), V = P - C; float gd = max(length(V), .01); V /= gd;
float pa = gd * 2. * Fov.x / max(Vsz.x, 1.); float3 m0 = cross(N, V); m0 = dot(m0, m0) > 1e-6 ? normalize(m0) : float3(1., 0., 0.);
float3 gx = m0 * pa, gy = cross(N, m0) * pa / max(abs(dot(N, V)), .05);
'''

# ── 地面 ──
# 入力: WP CamP NW Fov Vsz Rain / Nz(ゆらぎ) W0 W1 W2(種類の重み) Ld(R=用水路 G=濡れ B=陰り) / C0〜C14 N0〜N14(絵)
_GROUND = '''
struct BsG { float ss(float a, float b, float x) { float t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); } float3 ov(float3 a) { return a; } }; BsG g;
#define BsNZ(u, w) Nz.SampleGrad(NzSampler, (u), gx.xz / (w), gy.xz / (w))
float3 col = 0., nv = 0.; float2 nn = 0.; float ro = 0., hh = 0., W = 0.;
float4 nA = BsNZ(P.xz / 61., 61.), nB = BsNZ(P.xz / 337. + .2, 337.), nC = BsNZ(P.xz / 9., 9.), nD = BsNZ(P.xz / 2.3, 2.3);
'''
_NEAR = '''
float4 j1 = BsNZ(P.xz / 7., 7.), j2 = BsNZ(P.xz / 1.7, 1.7); float2 jw = (j1.rg - .5) * 1.5 + (j2.ba - .5) * .6, wu = (P.xz + jw + 512.) / 1024.; float wm = log2(max(max(length(gx.xz), length(gy.xz)) * .6, 1.));
float4 a0 = W0.SampleLevel(W0Sampler, wu, wm), a1 = W1.SampleLevel(W1Sampler, wu, wm), a2 = W2.SampleLevel(W2Sampler, wu, wm);
float3 land = Ld.SampleLevel(LdSampler, (P.xz + 512.) / 1024., wm).rgb; float wt = land.g, gao = land.b;
{ float soft = 1. - saturate(dot(a1, float4(1., 1., 1., 1.)) + a0.w + a2.x + a2.z + a2.w), rk = g.ss(.74, .60, N.y + (j1.b - .5) * .22 + (j2.r - .5) * .08) * soft, cst = g.ss(0., .5, a2.y);
  a0 = lerp(a0, float4(0., 1., 0., 0.), rk * (1. - cst)); float er = g.ss(.84, .73, N.y + (j1.g - .5) * .16) * soft * (1. - rk) * (1. - cst) * .75; a0 = lerp(a0, float4(0., 0., 1., 0.), er * g.ss(.4, .6, j1.a)); }
'''
_FAR = '''
float wt = 0., gao = 1.; float4 a0 = 0., a1 = 0., a2 = 0.; a0.y = g.ss(.70, .56, N.y + (BsNZ(P.xz / 70., 70.).r - .5) * .2); a0.x = 1. - a0.y;
{ float cs = g.ss(9., 2., P.y + 6. * (BsNZ(P.xz / 60., 60.).g - .5)) * step(0., P.z); a2.y = cs; a0 *= 1. - cs; }
'''
# BsLAY(重み, 絵, 倍率, 色, 凹凸, 粗さ)。繰り返しを隠すため、ずらした2枚を混ぜる。高さの高い絵ほど前に出る
_LAYERS = '''
float wg = max(0., 1. - dot(a0, float4(1., 1., 1., 1.)) - dot(a1, float4(1., 1., 1., 1.)) - dot(a2, float4(1., 1., 1., 1.)));
float kq = frac(nC.r * .8 + nA.g) * 7., kf = frac(kq), ki = floor(kq); float2 uv = P.xz / 2.1, ux = gx.xz / 2.1, uy = gy.xz / 2.1, oa = sin(float2(3., 7.) * ki), ob = sin(float2(3., 7.) * (ki + 1.));
#define BsLAY(w, T, sc, tint, ns, rr) if ((w) > .02) { float2 u = uv * (sc), dx = ux * (sc), dy = uy * (sc); float4 c1 = C##T.SampleGrad(NzSampler, u + oa, dx, dy), c2 = C##T.SampleGrad(NzSampler, u + ob, dx, dy), b1 = N##T.SampleGrad(NzSampler, u + oa, dx, dy), b2 = N##T.SampleGrad(NzSampler, u + ob, dx, dy); \\
  float4 c = lerp(c1, c2, g.ss(.35, .65, kf + (c1.g - c2.g) * .5)), b = lerp(b1, b2, g.ss(.35, .65, kf + (b1.g - b2.g) * .5)); float q = (w) * (.22 + b.b); q *= q; q *= q; col += c.rgb * (tint) * q; nn += (b.rg * 2. - 1.) * (ns) * q; ro += (rr) * q; hh += b.b * q; W += q; }
float dry = g.ss(.45, .8, nB.r * .6 + nA.r * .5); float3 gt = lerp(float3(.82, .90, .74), float3(1.22, 1.04, .80), dry) * (.62 + .74 * nA.b); float weed = g.ss(.40, .74, nC.g * .5 + nA.r * .35 + nD.b * .18);
BsLAY(wg * (1. - weed), 0, 1., gt, 1., .93) BsLAY(wg * weed, 1, .85, gt * float3(1.02, 1., .92), 1.1, .95)
float mo = g.ss(.42, .66, nA.g * .5 + nC.b * .35 + nD.r * .15); BsLAY(a0.x * (1. - mo), 5, 1.05, float3(.80, .80, .76) * (.6 + .7 * nA.b), 1., .96) BsLAY(a0.x * mo, 14, .9, float3(.74, .80, .66) * (.6 + .7 * nA.b), 1., .96)
BsLAY(a0.z, 2, 1., float3(.98, .96, .92) * (.7 + .5 * nC.r), 1.1, .95) BsLAY(a0.w, 9, 1.1, float3(.92, .84, .74) * (.85 + .25 * nC.g), 1., .95)
BsLAY(a1.x, 3, 1.5, float3(.98, .96, .92) * (.72 + .5 * nC.r), 1.1, .9) BsLAY(a1.y, 6, .9, float3(1., 1., 1.) * (.78 + .4 * nC.r), .8, .88)
float3 ct = float3(.86, .85, .81) * (.74 + .42 * nC.r);
if (a1.w > .02) { float2 sp = P.xz / 5., se = (.5 - abs(frac(sp) - .5)) * 5.; float sd = min(se.x, se.y), aa = abs(gx.x) + abs(gy.x) + abs(gx.z) + abs(gy.z), sh = frac(sin(dot(floor(sp), float2(12.9898, 78.233))) * 43758.5453), jl = g.ss(.022 + aa * .5, .006, sd) * g.ss(70., 22., gd);
  ct *= .84 + .24 * sh; ct *= 1. - .30 * g.ss(.62, .80, nC.a * .55 + nD.r * .45); ct = lerp(ct, ct * float3(1.08, .82, .60), g.ss(.68, .82, nD.b * .6 + nC.g * .4) * .5); ct *= 1. - .62 * jl; ct = lerp(ct, float3(.30, .38, .15), g.ss(.10, .0, sd) * g.ss(.54, .70, nD.g * .7 + nC.b * .35) * g.ss(40., 15., gd) * .8); }
BsLAY(a1.z, 7, 1.1, float3(1., 1., 1.) * (.75 + .45 * nA.b), 1.1, .97) BsLAY(a1.w, 8, .55, ct, .6, .86)
float dmp = g.ss(.25, .75, wt + (nC.g - .5) * .25); BsLAY(a2.x * (1. - dmp), 9, .8, float3(1.02, 1., .97) * (.84 + .3 * nC.r), .8, .95) BsLAY(a2.x * dmp, 10, .6, float3(1.02, 1., .98) * (.85 + .3 * nC.r), 1., .80)
float big = g.ss(.45, .62, nA.r * .6 + nC.r * .4); BsLAY(a2.z * (1. - big), 11, 1.05, float3(.95, .95, .95) * (.72 + .5 * nC.g), 1.35, .82) BsLAY(a2.z * big, 11, .52, float3(.92, .92, .90) * (.72 + .5 * nC.g), 1.5, .82)
BsLAY(a2.w, 13, .9, float3(1., 1., 1.) * (.8 + .4 * nA.b), 1.1, .72)
#undef BsLAY
'''
# 岩: 3方向から貼る。TS=横の面の絵 TU=上の面の絵
_ROCK = '''
#define BsROCK(w, TS, TU, sc, tint, rr, moss) if ((w) > .02) { float3 an = pow(abs(N), 5.); an /= an.x + an.y + an.z; float3 q = P / (sc), qx = gx / (sc), qy = gy / (sc), nw = 0., rc = 0.; float rh = 0.; \\
  if (an.x > .08) { float2 u = float2(q.z, -q.y), dx = float2(qx.z, -qx.y), dy = float2(qy.z, -qy.y); float3 b = N##TS.SampleGrad(NzSampler, u, dx, dy).rgb; rc += C##TS.SampleGrad(NzSampler, u, dx, dy).rgb * an.x; rh += b.b * an.x; b = b * 2. - 1.; nw += float3(0., -b.y, b.x) * an.x; } \\
  if (an.z > .08) { float2 u = float2(q.x, -q.y) + .37, dx = float2(qx.x, -qx.y), dy = float2(qy.x, -qy.y); float3 b = N##TS.SampleGrad(NzSampler, u, dx, dy).rgb; rc += C##TS.SampleGrad(NzSampler, u, dx, dy).rgb * an.z; rh += b.b * an.z; b = b * 2. - 1.; nw += float3(b.x, -b.y, 0.) * an.z; } \\
  if (an.y > .08) { float3 b = N##TU.SampleGrad(NzSampler, q.xz, qx.xz, qy.xz).rgb; rc += C##TU.SampleGrad(NzSampler, q.xz, qx.xz, qy.xz).rgb * an.y; rh += b.b * an.y; b = b * 2. - 1.; nw += float3(b.x, 0., b.y) * an.y; } \\
  rc /= max(step(.08, an.x) * an.x + step(.08, an.y) * an.y + step(.08, an.z) * an.z, .01); float4 m1 = BsNZ(P.xz / 47. + P.y / 90., 47.), m2 = Nz.SampleGrad(NzSampler, float2(P.x + P.z, P.y * 2.2) / 13., float2(gx.x + gx.z, gx.y * 2.2) / 13., float2(gy.x + gy.z, gy.y * 2.2) / 13.); \\
  rc *= (tint) * (.62 + .75 * m1.g) * (.75 + .5 * m2.r); rc = lerp(rc, rc * float3(1.18, .98, .78), g.ss(.5, .8, m2.b) * .7); float ms = (moss) * g.ss(.40, .68, m1.b * .5 + m2.g * .25 + N.y * .42 + (rh - .5) * .25); rc = lerp(rc, float3(.060, .082, .022) * (.5 + 1.6 * rc.g), ms * .85); \\
  float s = (w) * (.22 + rh); s *= s; s *= s; col += rc * s; nv += nw * 1.25 * s; ro += (rr) * s; hh += rh * s; W += s; }
BsROCK(a0.y, 4, 4, 5.2, float3(.92, .90, .84), .9, 1.) BsROCK(a2.y, 12, 4, 6.4, float3(.98, .95, .88), .84, 0.)
#undef BsROCK
'''
_FINISH = '''
W = max(W, 1e-5); col /= W; nn /= W; ro /= W; hh /= W; nv /= W; col *= .80 + .40 * nB.g; float fd = g.ss(260., 60., gd); nn *= fd; nv *= lerp(.45, 1., fd);
float hard = saturate(a1.y + a1.w + a0.z + a0.w + a1.x * .5), sk = g.ss(.02, .85, wt); col *= lerp(float3(1., 1., 1.), float3(.50, .52, .55), sk * (1. - a2.x * .55)); ro = lerp(ro, lerp(.34, .22, saturate(a2.x + a2.y)), sk);
{ float pd = g.ss(.56, .70, nA.r * .45 + nC.g * .55 - hh * .10) * hard * Rain * step(.9, N.y); col *= lerp(1., .62, Rain * .8); ro = lerp(ro, .06, pd); ro = lerp(ro, ro * .55, Rain * (1. - pd)); nn *= 1. - pd; col *= 1. - pd * .35; }
float can = a0.x * @CAN@; if (can > 0.) { float4 cn = BsNZ(P.xz / 34., 34.), cm = BsNZ(P.xz / 190., 190.); col = lerp(col, lerp(float3(.030, .055, .020), float3(.085, .125, .038), cn.b * .55 + cm.g * .6) * (.6 + .7 * cn.a), can); nn += (cn.gb - .5) * 2.6 * can; }
#undef BsNZ
Nrm = normalize(N + float3(nn.x, 0., nn.y) * .9 + nv).xzy; Rough = saturate(ro); AO = lerp(.55, 1., g.ss(0., .55, hh)) * gao; return max(col * lerp(.72, 1., gao), 0.);
'''
GROUND_IN = ('WP', 'CamP', 'NW', 'Fov', 'Vsz', 'Rain')
NEAR_LAYERS = tuple(range(15))
FAR_LAYERS = tuple(range(15))
GROUND = FOOT + _GROUND + _NEAR + _LAYERS + _ROCK + _FINISH.replace('@CAN@', 'g.ss(60., 240., gd)')
OUTER = FOOT + _GROUND + _FAR + _LAYERS + _ROCK + _FINISH.replace('@CAN@', '1.')

# 用水路の所だけ地面を抜く（中心から 0.354m まで）
CUT = 'return Ld.SampleLevel(LdSampler, (WP.xy * .01 + 512.) / 1024., 0.).r - .118 + .5;'

# ── 石垣・コンクリート・岸壁など（mason.js の色の計算） ──
# 入力: Uv(m) VC(頂点の色) TW(横の向き) + 地面と同じ物。Kind は組み立てるときに決まる
_WALL = FOOT + '''
struct BsG { float ss(float a, float b, float x) { float t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); } }; BsG g;
#define BsNZ(u, w) Nz.SampleLevel(NzSampler, (u), log2(max(pa * 256. / (w), 1.)))
float4 q1 = BsNZ(float2(P.x + P.z, P.y) / 7., 7.), q2 = BsNZ(float2(P.x + P.z, P.y) / 1.9 + .3, 1.9), q3 = BsNZ(float2((P.x + P.z) * 1.3, P.y * .16), 2.); float3 col = 0.; float2 nn = 0.; float ro = .9, ao = 1.; float up = saturate(N.y);
float3 T = normalize(TW.xzy + 1e-5), B = normalize(cross(N, T)); if (B.y > .1) B = -B;
'''
WALL_KIND = {
    'con': '''float2 u = Uv / 1.9; float3 b = N8.SampleGrad(NzSampler, u, gx.xy / 1.9, gy.xy / 1.9).rgb; col = C8.SampleGrad(NzSampler, u, gx.xy / 1.9, gy.xy / 1.9).rgb * float3(.98, .97, .92) * (.70 + .45 * q1.r);
  float2 se = abs(frac(Uv / float2(1.8, .9)) - .5) * float2(1.8, .9); float jl = g.ss(.018 + pa, .004, min(.9 - se.x, .45 - se.y)) * g.ss(60., 15., gd); col *= 1. - .35 * jl; col *= 1. - .42 * g.ss(.45, .85, q3.g) * (1. - up); col = lerp(col, float3(.10, .125, .05), g.ss(.62, .82, q1.b * .6 + q2.g * .4 + up * .08) * .7); nn = (b.rg * 2. - 1.) * .6; ro = .88;''',
    'stone': '''float2 u = Uv / 2.6; float3 b = N15.SampleGrad(NzSampler, u, gx.xy / 2.6, gy.xy / 2.6).rgb; col = C15.SampleGrad(NzSampler, u, gx.xy / 2.6, gy.xy / 2.6).rgb * (.68 + .55 * q1.r); col = lerp(col, float3(.055, .080, .022) * (.6 + b.b), g.ss(.50, .72, q1.g * .55 + q2.b * .3 + (1. - b.b) * .2 + up * .15) * .8); nn = (b.rg * 2. - 1.) * 1.25; ro = .92; ao = .45 + .55 * b.b;''',
    'kenchi': '''float2 s = Uv / .42, d = float2(s.x + s.y, s.x - s.y) * .7071, i = floor(d), f = abs(frac(d) - .5); float e = .5 - max(f.x, f.y), h1 = frac(sin(dot(i, float2(12.9898, 78.233))) * 43758.5453), jl = g.ss(.055 + pa, .015, e); float2 u = Uv / 1.7 + h1 * 7.; float3 b = N4.SampleGrad(NzSampler, u, gx.xy / 1.7, gy.xy / 1.7).rgb;
  col = lerp(C8.SampleGrad(NzSampler, u, gx.xy / 1.7, gy.xy / 1.7).rgb, C4.SampleGrad(NzSampler, u, gx.xy / 1.7, gy.xy / 1.7).rgb, .55) * (.72 + .4 * h1) * (.72 + .45 * q1.r); col *= 1. - .55 * jl; col *= 1. - .35 * g.ss(.45, .85, q3.g); col = lerp(col, float3(.07, .095, .03), g.ss(.52, .74, q1.g * .55 + q2.b * .35 + jl * .2) * .75);
  float2 sl = (f.x > f.y ? float2(sign(frac(d.x) - .5), 0.) : float2(0., sign(frac(d.y) - .5))) * g.ss(.14, .03, e) * .9; nn = float2(sl.x + sl.y, sl.x - sl.y) * .7071 + (b.rg * 2. - 1.) * .7; ro = .9; ao = 1. - .5 * jl;''',
    'sod': '''float2 u = P.xz / 2.1; float3 b = N1.SampleGrad(NzSampler, u, gx.xz / 2.1, gy.xz / 2.1).rgb; col = C1.SampleGrad(NzSampler, u, gx.xz / 2.1, gy.xz / 2.1).rgb * (.66 + .6 * q1.b); nn = b.rg * 2. - 1.; ro = .95; ao = .5 + .5 * b.b;''',
    'paint': '''col = VC * (.86 + .2 * q1.r); float rs = g.ss(.70, .86, q2.g * .6 + q1.b * .4); col = lerp(col, float3(.16, .062, .024) * (.6 + .8 * q2.r), rs); ro = lerp(.42, .88, rs); nn = (q2.rg - .5) * .25 * rs;''',
    'ditch': '''float2 u = Uv / 1.4; float3 b = N8.SampleGrad(NzSampler, u, gx.xy / 1.4, gy.xy / 1.4).rgb; col = C8.SampleGrad(NzSampler, u, gx.xy / 1.4, gy.xy / 1.4).rgb * (.62 + .4 * q1.r); col = lerp(col, float3(.05, .068, .026), g.ss(.42, .66, q2.b * .5 + q1.g * .4 + (1. - up) * .22) * .8); nn = (b.rg * 2. - 1.) * .7; ro = .8;''',
    'sea': '''float2 u = Uv / 2.1; float3 b = N8.SampleGrad(NzSampler, u, gx.xy / 2.1, gy.xy / 2.1).rgb; col = C8.SampleGrad(NzSampler, u, gx.xy / 2.1, gy.xy / 2.1).rgb * (.74 + .4 * q1.r); float2 se = abs(frac(Uv / float2(5., 1.7)) - .5) * float2(5., 1.7); col *= 1. - .4 * g.ss(.03 + pa, .006, min(2.5 - se.x, .85 - se.y));
  float y = P.y - @SEA@ + (q1.g - .5) * .5; col *= lerp(1., .42, g.ss(1.0, .35, y)); col = lerp(col, float3(.038, .052, .016) * (.6 + q2.r), g.ss(.75, .15, y) * .8); col = lerp(col, float3(.52, .50, .45), g.ss(.62, .78, q2.g) * g.ss(.5, .8, y) * g.ss(1.5, .9, y) * .55); col = lerp(col, col * float3(1.1, .75, .5), g.ss(.6, .85, q3.g) * .5 * (1. - up)); nn = (b.rg * 2. - 1.) * .7; ro = lerp(.88, .38, g.ss(.9, .2, y));''',
    'wood': '''float gr = q3.r * .5 + BsNZ(float2(Uv.x * .35, Uv.y * 5.), .5).b * .5; col = VC * (.55 + .8 * gr); col = lerp(col, dot(col, .333) * float3(1.05, 1., .92), .45); nn = float2((gr - .5) * .5, 0.); ro = .86;''',
    'rust': '''col = lerp(float3(.105, .048, .022), float3(.19, .080, .032), q2.r) * (.7 + .5 * q1.g); nn = (q2.rg - .5) * .4; ro = .82;''',
}
_WALL_END = '''
#undef BsNZ
float wl = Rain * (.5 + .5 * up); col *= lerp(1., .62, wl); ro = lerp(ro, ro * .45, wl); float fd = g.ss(160., 40., gd); Nrm = normalize(N + (T * nn.x + B * nn.y) * fd).xzy; Rough = saturate(ro); AO = ao; return max(col, 0.);
'''


def wall(kind, sea):
    # 壁の絵は uv がメートル。1画素の広さは「壁に沿った向き」で測る
    code = _WALL + '{ ' + WALL_KIND[kind] + ' }' + _WALL_END
    if kind != 'sod':
        code = code.replace('gx.xy', 'wx').replace('gy.xy', 'wy').replace('struct BsG', 'float2 wx = float2(pa, 0.), wy = float2(0., pa / max(abs(dot(N, V)), .05));\nstruct BsG', 1)
    return code.replace('@SEA@', num(sea))


WALL_LAYERS = {'con': (8,), 'stone': (15,), 'kenchi': (4, 8), 'sod': (1,), 'paint': (), 'ditch': (8,), 'sea': (8,), 'wood': (), 'rust': ()}

# ── 道 ──
# 入力: 地面と同じ + Uv(x=道の横位置m+16×(半幅×4), y=道のりm) VC(G=交差点の印)
ROAD = FOOT + '''
struct BsG { float ss(float a, float b, float x) { float t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); } }; BsG g;
#define BsNZ(u, w) Nz.SampleGrad(NzSampler, (u), gx.xz / (w), gy.xz / (w))
float4 nA = BsNZ(P.xz / 61., 61.), nC = BsNZ(P.xz / 9., 9.), nD = BsNZ(P.xz / 2.3, 2.3), nE = BsNZ(P.xz / .7, .7); float2 u = P.xz / 2.1 * @SC@, dx = gx.xz / 2.1 * @SC@, dy = gy.xz / 2.1 * @SC@; float3 b = N@L@.SampleGrad(NzSampler, u, dx, dy).rgb, col = C@L@.SampleGrad(NzSampler, u, dx, dy).rgb * @TINT@ * (.80 + .36 * nC.r); float2 nn = b.rg * 2. - 1.; float ro = @RO@, kw = floor((Uv.x + 8.) / 16.), hw = kw * .25, x = Uv.x - kw * 16., ax = abs(x), open = VC.g;
#if @PAVED@
{ float lane = hw > 2.6 ? abs(ax - hw * .5) : ax, rut = g.ss(.55, .15, abs(lane - .72)); col *= 1. - .13 * rut; ro -= .08 * rut;
  float2 pc = floor(float2(x / 1.7 + 40., Uv.y / 3.3)); float ph = frac(sin(dot(pc, float2(12.9898, 78.233))) * 43758.5453); col *= lerp(1., .66 + .16 * nD.r, step(.93, ph) * (1. - open));
  float ck = abs(BsNZ(P.xz / 5.3 + .17, 5.3).g + nD.g * .22 - .61); col *= 1. - .62 * g.ss(.010 + pa * .3, .002, ck) * g.ss(.42, .62, nA.g * .5 + nC.b * .5) * g.ss(55., 12., gd);
  col *= 1. - .30 * g.ss(.66, .84, nC.a * .6 + nD.r * .4); col = lerp(col, col * float3(1.05, .96, .80) * .82, g.ss(hw * .72, hw, ax) * .65); }
#else
{ float rut = g.ss(.42, .10, abs(ax - .72)); col *= 1. - .18 * rut; nn *= 1. - .5 * rut; }
#endif
float pd = g.ss(.52, .66, nA.r * .30 + nC.g * .45 + nD.g * .15 + g.ss(.6, .15, abs(ax - .72)) * .12 - b.b * .06) * Rain * step(.9, N.y); float2 rp = (nE.rg - .5) * .10 * Rain;
col *= lerp(1., .58, Rain * .85); ro = lerp(ro, ro * .5, Rain); col *= 1. - pd * .40; ro = lerp(ro, .05, pd); nn = lerp(nn * @BUMP@, rp, pd) * g.ss(220., 50., gd);
#undef BsNZ
Nrm = normalize(N + float3(nn.x, 0., nn.y) * .8).xzy; Rough = saturate(ro); return max(col, 0.);
'''
ROADS = {'asphalt': (6, 1., (.92, .93, .96), .86, 1, .8), 'concrete': (8, .8, (.92, .91, .86), .86, 1, .6), 'dirt': (2, 1., (1., .97, .90), .95, 0, 1.1), 'gravel': (3, 1.4, (.98, .96, .92), .92, 0, 1.1)}


def road(kind):
    l, sc, t, ro, pv, bump = ROADS[kind]
    return fill(ROAD, SC=sc, L=str(l), TINT='float3(%s)' % ', '.join(num(v) for v in t), RO=ro, PAVED=str(pv), BUMP=bump), l


# ── 海 ──
def sea_struct(sea):
    """海の波。sea = water.bin の説明のうち海の項目"""
    S = [TAU / p for p, _ in SWELL]
    k = dict(X0=sea['x0'], Z0=sea['z0'], CELL=sea['cell'], NX=sea['nx'] - 1.001, NZ=sea['nz'] - 1.001, TM=sea['tmax'], S0=S[0], S1=S[1], S2=S[2], GW=S[0] / 3.3,
             ZA=sea['z0'] + (sea['nz'] - 1) * sea['cell'] - 60, ZB=sea['z0'] + (sea['nz'] - 1) * sea['cell'] - 4, KX=sea['kx'], KZ=sea['kz'], C0=sea['c0'], A0=SWELL[0][1], A1=SWELL[1][1], A2=SWELL[2][1],
             CHOP=' + '.join('%s * sin(%s * x + %s * z - Ph1.%s)' % (num(a), num(math.cos(d) * TAU / L), num(math.sin(d) * TAU / L), 'xyzw'[i]) for i, (d, L, a) in enumerate(CHOP)))
    return fill('''
struct BsSea {
float4 Ph0, Ph1; float T, A, d, Ts, dep, bch, tur; float brk, pp, rm, u;
float ss(float a, float b, float v) { float t = saturate((v - a) / (b - a)); return t * t * (3. - 2. * t); }
float mixf(float a, float b, float t) { return a + (b - a) * t; }
void add(float3 s0, float3 s1, float3 s2, float w) {
  float3 a = floor(s0 * 255. + .5), b = floor(s1 * 255. + .5), c = floor(s2 * 255. + .5); float cl = floor(c.y / 16.);
  A += a.x / 255. * w; bch += a.y / 255. * w; tur += a.z / 255. * w; dep += ((b.x * 256. + b.y) / 65535. * 60. - 30.) * w; d += (b.z / 255. * 64. - 32.) * w; T += (c.x * 16. + cl) / 4095. * @TM@ * w; Ts += ((c.y - cl * 16.) * 256. + c.z) / 4095. * @TM@ * w; }
void tap(Texture2D S0, Texture2D S1, Texture2D S2, float x, float z) {
  T = 0.; A = 0.; d = 0.; Ts = 0.; dep = 0.; bch = 0.; tur = 0.; float qx = clamp((x - @X0@) / @CELL@, 0., @NX@), qz = clamp((z - @Z0@) / @CELL@, 0., @NZ@); int i = int(qx), j = int(qz); float u1 = qx - float(i), v1 = qz - float(j);
  add(S0.Load(int3(i, j, 0)).rgb, S1.Load(int3(i, j, 0)).rgb, S2.Load(int3(i, j, 0)).rgb, (1. - u1) * (1. - v1)); add(S0.Load(int3(i + 1, j, 0)).rgb, S1.Load(int3(i + 1, j, 0)).rgb, S2.Load(int3(i + 1, j, 0)).rgb, u1 * (1. - v1));
  add(S0.Load(int3(i, j + 1, 0)).rgb, S1.Load(int3(i, j + 1, 0)).rgb, S2.Load(int3(i, j + 1, 0)).rgb, (1. - u1) * v1); add(S0.Load(int3(i + 1, j + 1, 0)).rgb, S1.Load(int3(i + 1, j + 1, 0)).rgb, S2.Load(int3(i + 1, j + 1, 0)).rgb, u1 * v1);
  float o = ss(@ZA@, @ZB@, z); T = mixf(T, (@KX@ * x + @KZ@ * (z - 600.)) / @C0@ + 12., o); A = mixf(A, 1., o); dep = mixf(dep, 14., o); d = mixf(d, 300., o); }
float wave(float x, float z) {
  float n1 = .55 * sin(x * .031 + 1.3 * sin(z * .021)) + .35 * sin(x * .083 + 2.1 + z * .05), t1 = Ph0.x - @S0@ * T + n1, t2 = Ph0.y - @S1@ * T + 1.7 * n1 + 1., t3 = Ph0.z - @S2@ * T + 2.6 * n1 + 2.4;
  float grp = .80 + .30 * sin(Ph0.w - @GW@ * T + x * .013), dm = max(dep, .02), sho = clamp(pow(9. / max(dep, .3), .25), 1., 1.9), ar = @A0@ * A * grp * sho, lim = .36 * dm, am = min(ar, lim), s = ss(.25, .95, ar / lim);
  float th = t1 + .62 * s * cos(t1), q = .5 + .5 * cos(th), pr = mixf(cos(th), 2. * q * q * q - .625, s), dk = min(1., dm / 3.), h = am * pr + A * dk * (@A1@ * cos(t2) + @A2@ * cos(t3));
  h += (.25 + .75 * A) * ss(.15, 2.4, dep) * (@CHOP@);
  float ts = Ph0.x - @S0@ * Ts + n1; u = frac(ts / 6.2831853 + .92); rm = (.10 + .30 * bch) * max(A, .12) * (.80 + .30 * sin(Ph0.w - @GW@ * Ts + x * .013)) * (.86 + .14 * sin(x * .37 + 1.7 * sin(x * .11)));
  float r = rm * (u < .3 ? sin(u / .3 * 1.5707963) : .5 + .5 * cos((u - .3) / .7 * 3.14159265)); h += r * exp(-max(d, 0.) / 5.); brk = ss(.55, 1., ar / lim) * ss(9., 3., dep); pp = frac(th / 6.2831853); return h; }
};
''', **k)


SEA_WPO = '''
BsSea s; s.Ph0 = Ph0; s.Ph1 = Ph1; float x = WP.x * .01, z = WP.y * .01; s.tap(S0, S1, S2, x, z); float k = s.ss(14., 5., Uv.x); return float3(0., 0., s.wave(x, z) * k * 100.);
'''
# 川の水面を、海へ入る所で海の波へなめらかにつなぐ
RIVER_WPO = '''
float3 a = R2.SampleLevel(R2Sampler, float2((Uv.x + .5) / @RW@, (Uv.y + .5) / @RH@), 0.).rgb; if (a.r < .004) return float3(0., 0., 0.);
BsSea s; s.Ph0 = Ph0; s.Ph1 = Ph1; float x = WP.x * .01, z = WP.y * .01; s.tap(S0, S1, S2, x, z); return float3(0., 0., (@LEVEL@ + s.wave(x, z) - WP.z * .01) * a.r * 100.);
'''

_WATER = '''
struct BsW { float ss(float a, float b, float x) { float t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); }
  float foam(float cov, float lace, float body) { float e = 1. - cov, v = lerp(lace, 1., body); return ss(e - .06, e + .46, v) * ss(.02, .16, cov); }
  float2 rain(float2 p, float gd, float t0, float k) { float2 o = float2(0., 0.), q = p * 2.2; for (int i = 0; i < 2; i++) { float2 c = floor(q), f = frac(q) - .5; float h = frac(sin(dot(c, float2(127.1, 311.7)) + float(i) * 7.) * 43758.5), t = frac(t0 * 1.1 + h), d = length(f - (h - .5) * .4); o += normalize(f + 1e-3) * sin((d - t * .5) * 46.) * ss(.09, .0, abs(d - t * .5)) * (1. - t); q = q * 1.37 + 5.3; } return o * .30 * k * ss(40., 6., gd); } }; BsW g;
#define BsWV(u) Wv.SampleGrad(FmSampler, (u), gx.xz, gy.xz)
#define BsTX(t, u, k) t.SampleGrad(FmSampler, (u) * (k), gx.xz * (k), gy.xz * (k))
#define BsSL(u, k) (Wv.SampleGrad(FmSampler, (u), gx.xz * (k), gy.xz * (k)).rg * 2. - 1.)
#define BsWARP(p) ((p) + (BsTX(Fm, p, .23).ba - .5) * .85 + (Fm.SampleGrad(FmSampler, (p) * .71 + .3, gx.xz * .71, gy.xz * .71).ba - .5) * .28)
'''
_WATER_END = '''
#undef BsWV
#undef BsTX
#undef BsSL
#undef BsWARP
foam *= Vis; Nrm = normalize(lerp(gW, normalize(mW - float3(fS.x, 0., fS.y)), foam * .85)).xzy; Rough = lerp(saturate(rgh), .8, foam); Foam = foam; { float3 st = sig * Unit, sc = st * min(sca * ScaK, .9); Scat = sc; Absb = st - sc; } return foamC;
'''
# 海の画素。水の色（吸収 sig・散乱 sca）は Web版 src/world/aqua.js の海と同じ数値にする（tests/test_python.py が見比べる）。Uv.y = 地面の高さ−水面（この升の）
SEA_PIX = FOOT + _WATER + '''
BsSea s; s.Ph0 = Ph0; s.Ph1 = Ph1; float e = gd < 60. ? .35 : .8; s.tap(S0, S1, S2, P.x + e, P.z); float hx = s.wave(P.x + e, P.z); s.tap(S0, S1, S2, P.x, P.z + e); float hz = s.wave(P.x, P.z + e); s.tap(S0, S1, S2, P.x, P.z); float h0 = s.wave(P.x, P.z), kp = s.ss(14., 5., Uv.x);
float Vis = 1., far = g.ss(20., 260., gd), dep = s.dep, sd = s.d, bch = s.bch, film = h0 - Uv.y; float3 mW = normalize(float3((h0 - hx) / e * kp, 1., (h0 - hz) / e * kp));
float2 Q = P.xz, wd = float2(-.35, -.94) * Tm, wp = float2(wd.y, -wd.x); float2 s1 = BsSL(Q * .021 + wd * .011, .021) + BsSL(Q * .034 - wp * .006 + wd * .012 + .4, .034), s2 = BsSL(Q * .085 + wd * .035, .085) + BsSL(Q * .131 + wd * .03 + wp * .02 + .7, .131), s3 = BsSL(Q * .39 + wd * .10, .39) + BsSL(Q * .61 - wp * .07 + wd * .09, .61);
float calm = lerp(.42, 1., s.A), gust = .55 + .9 * Fm.SampleLevel(FmSampler, Q * .0031 + wd * .0007, 0.).b; float2 ws = (s1 * .10 + s2 * .10 * (1. - far * .5) + s3 * .085 * (1. - far)) * calm * gust; ws *= g.ss(-.05, .6, dep) * .75 + .25; ws += g.rain(Q, gd, Tm, Rain);
float3 gW = normalize(mW * float3(lerp(1., .5, far), 1., lerp(1., .5, far)) + float3(-ws.x, 0., -ws.y)); float2 Pw = BsWARP(Q + wd * .03); float4 l0 = BsTX(Fm, Pw, .37), l1 = Fm.SampleGrad(FmSampler, Pw * 1.27 + .3, gx.xz * 1.27, gy.xz * 1.27), l2 = Fm.SampleGrad(FmSampler, Q * .043 + Tm * .002, gx.xz * .043, gy.xz * .043);
float crest = s.brk * (g.ss(.90, 1., s.pp) + exp(-s.pp * 4.2)), trail = s.brk * exp(-s.pp * 1.7) * .62, cov = max(crest * 1.15, trail), surf = g.ss(16., 2., sd) * bch * s.A; cov = max(cov, surf * (.30 + .28 * l2.b));
cov = max(cov, (1. - bch) * s.A * g.ss(6.5, .4, sd) * (.30 + .85 * exp(-s.u * 3.2) * g.ss(0., .05, s.u))); cov = max(cov, g.ss(1.6, .1, sd) * .34);
{ float2 R = float2(Q.x * .94 + Q.y * .34, Q.y * .94 - Q.x * .34); float c1 = Fm.SampleGrad(FmSampler, R * float2(.034, .115) + wd * float2(.010, .050), gx.xz * .1, gy.xz * .1).b, c2 = Fm.SampleLevel(FmSampler, Q * .0125 + Tm * float2(.0035, -.0021), 0.).b; cov = max(cov, g.ss(.80, .93, c1) * g.ss(.60, .80, c2) * s.A * .62 * g.ss(4., 7., dep) * g.ss(260., 90., gd)); }
float pat = l0.r * .60 + l1.r * .26 + l1.g * .14, foam = g.foam(saturate(cov * (.62 + .6 * l2.b)), pat, g.ss(.6, 1., cov) * .6); foam *= lerp(1., .7, g.ss(60., 500., gd)); float4 l3 = Fm.SampleGrad(FmSampler, Pw * 3.9 + .1, gx.xz * 3.9, gy.xz * 3.9);
if (bch > .22) { float up = g.ss(.34, .24, s.u), lead = g.ss(.055, .0, film) * up, fm = max(lead * 1.05, (.16 + .40 * l2.b * l2.b) * exp(-max(s.u - .28, 0.) * 3.)) * g.ss(0., .012, film) * g.ss(3., 0., sd); foam = max(foam, g.foam(saturate(fm), l0.r * .6 + l1.r * .4, g.ss(.7, 1., fm) * .7)); }
float3 foamC = float3(.66, .682, .692) * (.46 + .36 * l1.g + .12 * l0.a + .26 * l3.g * (1. - far)); float2 fS = (float2(l3.r - .4, l3.g - .6) * .55 + (l1.rg - .5) * .6) * (1. - far);
float tur = max(bch * g.ss(1.8, .2, dep) * .85, s.tur), sh2 = g.ss(7., 1.5, dep); float3 sig = lerp(float3(.30, .125, .125), float3(.75, .42, .55), tur), sca = lerp(lerp(float3(.0040, .020, .032), float3(.011, .042, .042), sh2), float3(.105, .125, .090), tur * .72);
sca = lerp(sca, float3(.035, .050, .052), Rain * .5); sca *= 1. + 1.6 * g.ss(.15, .8, s.brk) * g.ss(.75, 1., s.pp); float rgh = lerp(.07, .26, g.ss(8., 420., gd)); Spec = .255 * g.ss(0., .03, film);
''' + _WATER_END

# 川の画素。Uv = 流れの表の番地（横=列、縦=行）
RIVER_PIX = FOOT + _WATER + '''
float2 at = float2((Uv.x + .5) / @RW@, (Uv.y + .5) / @RH@); float3 r0 = R0.SampleLevel(R0Sampler, at, 0.).rgb, r1 = R1.SampleLevel(R1Sampler, at, 0.).rgb, r2 = R2.SampleLevel(R2Sampler, at, 0.).rgb;
int ri = int(R2.Load(int3(int(Uv.x + .5), int(Uv.y + .5), 0)).b * 255. / 40. + .5) * 3, rw = int(Uv.y); float rf = Uv.y - float(rw); float3 e0 = R3.Load(int3(ri, rw, 0)).rgb, e1 = R3.Load(int3(ri, rw + 1, 0)).rgb, w0 = R3.Load(int3(ri + 1, rw, 0)).rgb, w1 = R3.Load(int3(ri + 1, rw + 1, 0)).rgb; float2 tg = lerp(R3.Load(int3(ri + 2, rw, 0)).rg, R3.Load(int3(ri + 2, rw + 1, 0)).rg, rf) * 255. / 127.5 - 1.004;
float sa = lerp(dot(floor(e0.rg * 255. + .5), float2(256., 1.)), dot(floor(e1.rg * 255. + .5), float2(256., 1.)), rf) / 65535. * 2048., wm = lerp(dot(floor(w0.rg * 255. + .5), float2(256., 1.)), dot(floor(w1.rg * 255. + .5), float2(256., 1.)), rf) / 65535. * 64., n1 = max(floor(e0.b * 255. + .5) - 1., 1.);
float2 q = float2(((Uv.x - floor(w0.b * 255. + .5)) / n1 - .5) * wm, sa), vT = normalize(tg + 1e-4), vP = float2(-vT.y, vT.x), fl = (r0.rg * 255. - 128.) / 127. * 6.; float spd = length(fl), fo = r0.b, tb = r1.r, sh = r1.g * 50., fade = r1.b * (1. - r2.r), dep = r2.g * 6. - 1., far = g.ss(12., 120., gd); float3 mW = N;
float nzp = Fm.SampleLevel(FmSampler, q * .037, 0.).b, ph = Tm + nzp * 1.4, p0 = frac(ph), p1 = frac(ph + .5), k0 = 1. - abs(1. - 2. * p0), k1 = 1. - k0; float2 a0 = q - fl * (p0 - .5) + floor(ph) * .37, a1 = q - fl * (p1 - .5) + 3.7 + floor(ph + .5) * .37;
#define BsFL2(t, a, b, k) (t.SampleGrad(FmSampler, (a) * (k), gx.xz * (k), gy.xz * (k)) * k0 + t.SampleGrad(FmSampler, (b) * (k), gx.xz * (k), gy.xz * (k)) * k1)
float slk = BsFL2(Fm, a0, a1, float2(.045, .011)).a; float2 s1 = BsFL2(Wv, a0, a1, float2(.16, .10)).rg * 2. - 1., s2 = BsFL2(Wv, a0, a1, float2(.58, .17)).rg * 2. - 1., s3 = BsFL2(Wv, a0, a1, float2(1.55, .62)).rg * 2. - 1.;
float ag = (.30 + .34 * g.ss(.25, 1.6, spd)) * lerp(.16, 1.55, g.ss(.34, .68, slk)) + .75 * tb; float2 sn = s1 * float2(.34, .21) + s2 * float2(.42, .13) * (.6 + tb) + s3 * float2(.22, .12) * g.ss(.1, 1., spd + tb) * (1. - far * .8); sn *= ag * lerp(1., .5, far);
float2 wl = BsSL(P.xz * .11 + Tm * float2(.013, .008), .11) + BsSL(P.xz * .73 - Tm * float2(.05, .03), .73) * .7, ws = sn.x * vP + sn.y * vT + wl * .028; ws *= g.ss(0., .12, sh) * .6 + .4; ws += g.rain(P.xz, gd, Tm, Rain); float3 gW = normalize(mW + float3(-ws.x, 0., -ws.y));
float bank = g.ss(.50, 0., sh + (nzp - .5) * .5) * g.ss(.35, 1.5, spd) * .42; float4 ga = BsFL2(Fm, a0, a1, float2(.19, .075)); float cov = saturate(max(fo, bank) * lerp(.56 + .62 * ga.a, .88, .55 * g.ss(.45, .9, tb)) + g.ss(.66, .92, ga.b) * .24 * g.ss(.15, .5, spd + fo) * g.ss(.05, .3, fo + bank));
float rz = g.ss(.45, .9, tb), pz = Fm.SampleGrad(FmSampler, q * float2(.150, .052) + .13, gx.xz * .15, gy.xz * .15).b, pk = lerp(1., .30 + .95 * g.ss(.36, .66, pz * .75 + ga.a * .25), rz * (1. - .65 * g.ss(.6, .95, fo))); cov *= pk;
float4 pool = @POOL@; float2 pd = P.xz - pool.xy; float pr = length(pd); if (pr < 14. && abs(P.y - pool.z) < 1.2) { float2 pu = pd / max(pr, .3); float pn = Fm.SampleLevel(FmSampler, pd * .16 - pu * Tm * .05, 0.).b, pR = pool.w * .55 + 1.7, ba = g.ss(pR + 3.4, pR - 1.2, pr + (pn - .5) * 3.4) * (.50 + .42 * g.ss(pR + .6, pR - 1.4, pr)), wv = g.ss(13., 2.5, pr), ph2 = sin(pr * 5.2 - Tm * 5.4 + pn * 3.) + .6 * sin(pr * 3.1 - Tm * 3.9 + pn * 5.); cov = max(cov, max(ba, .40 * g.ss(11., 3., pr) * g.ss(.40, .75, pn))); tb = max(tb, ba); gW = normalize(gW + float3(pu.x, 0., pu.y) * ph2 * .17 * wv); }
float2 b0 = BsWARP(a0), b1 = BsWARP(a1); float4 fa = BsFL2(Fm, b0, b1, float2(.62, .30)), ha = BsFL2(Fm, b0, b1, float2(2.1, 2.1)), ka = BsFL2(Fm, b0, b1, float2(5.3, 5.3)), m2 = BsFL2(Wv, b0, b1, float2(.95, .62)), m3 = BsFL2(Wv, a0, a1, float2(.27, .19));
#undef BsFL2
float lump = saturate(m2.b * .55 + m3.b * .75 - .15); float2 fS; { float2 l = (m2.rg * 2. - 1.) * 2. + (m3.rg * 2. - 1.) * 1.4; fS = (l.x * vP + l.y * vT) * (1. - far * .7); }
float pat = lerp(fa.r * .34 + ha.g * .20 + ga.a * .28 + ka.g * .18, ha.r * .20 + ha.g * .18 + ka.g * .22 + lump * .46, g.ss(.35, .8, cov)), foam = g.foam(cov, pat, g.ss(.6, 1., cov) * .30); foam = lerp(foam, clamp(fo * pk * 1.05 - .10, 0., .82), g.ss(45., 190., gd)); float3 foamC = lerp(float3(.20, .235, .225), float3(.60, .625, .62), saturate(lump * .95 + ka.g * .32 - .16));
float3 sig = float3(.42, .340, .455) * (1. + .8 * tb * fo), sca = lerp(float3(.0185, .0235, .0135), float3(.12, .14, .125), saturate(fo * tb) * .7); sig = lerp(sig, float3(1.5, 1.2, 1.5), Rain * .35); sca = lerp(sca, float3(.085, .080, .055), Rain * .5); sig = lerp(sig, float3(.30, .125, .125), r2.r * .8); sca = lerp(sca, float3(.011, .042, .042), r2.r * .8);
float rgh = lerp(.06, .20, far) + .10 * tb, Vis = 1.; Spec = .255 * g.ss(0., .05, dep); Mask = fade * 1.5 - .25 - (ga.b * .6 + ha.g * .4 - .5) * 1.1 * step(fade, .985) + step(.985, fade);
''' + _WATER_END

# 滝。Uv.x = 横の位置m+32 + 64×(重ねの番号 + 2×(幅×4))、Uv.y = 落ちた時間(秒) + 8×(落差×8)、頂点色の赤=岩をすべる度合い。
# 頂点色の緑が .1 より大きい所は、高い滝の「筋」（緑=筋の真ん中ほど大きい、青=筋ごとの番号）
FALL_PIX = FOOT + '''
struct BsG { float ss(float a, float b, float x) { float t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); } }; BsG g;
#define BsFM(u, k) Fm.SampleGrad(FmSampler, (u), float2(pa, 0.) * (k), float2(0., pa * .25) * (k))
float lw = floor(Uv.x / 64.), sk = step(.1, VC.g), ly = sk > .5 ? 1. + VC.b : fmod(lw, 2.), w = floor(lw / 2.) / 4., u = Uv.x - lw * 64. - 32., hv = floor(Uv.y / 8.), hF = hv / 8., t = Uv.y - hv * 8., sd = VC.r, ed = sk > .5 ? max(VC.g - .2, 0.) * .775 : max(w * .5 - abs(u), 0.), tall = g.ss(2., 8., hF), tm = t - Tm; float3 mW = dot(N, V) > 0. ? -N : N;
float wob = (BsFM(float2(u * .05 + ly * .3, Tm * .021), .05).b - .5) * tall, uu = u + wob * .5 * t + (BsFM(float2(u * .29, tm * .7), .3).b - .5) * (hF > 3. ? .20 : .45) * t * tall;
#define BsCL(o) dot(float3(BsFM(float2(uu * .19 + ly * .37, (tm + (o)) * .95), .2).a, BsFM(float2(uu * .55 + ly * .61, (tm + (o)) * 2.1 + .3), .55).a, BsFM(float2(uu * .13 + ly * .43, (tm + (o)) * .45), .13).b), float3(.36, .26, .40))
float D = BsCL(0.); float4 a = BsFM(float2(uu * .21 + ly * .37, tm * 1.05), .21), b = BsFM(float2(uu * .62 + ly * .61, tm * 2.3 + .3), .62), c = BsFM(float2(uu * 1.7, tm * 4.2), 1.7); D = max(D, max(BsCL(.05) - .04, BsCL(.12) - .09)); D += (c.g - .5) * .16;
#undef BsCL
float rk = BsFM(float2(u * .085 + .31, .37 + t * .06), .085).b, down = g.ss(.05, .42, t), low = g.ss(.45, 1.5, t) * tall, thr = lerp(-.35, .30, down * (.45 + .55 * tall)) + low * .05 - (rk - .42) * .62 * lerp(.4, 1., tall) - sd * .12 + ly * .10, al = g.ss(thr, thr + .36, D), tn = saturate(t / sqrt(2. * hF / 9.81 + .1)); float4 s1 = BsFM(float2(uu * .62 + ly * 3.7, tm * .62), .62), s2 = BsFM(float2(uu * 1.9 + ly * 5.1, tm * 1.7), 1.9); float ck = BsFM(float2(uu * .33 + ly * 2.3, tm * 1.15 + ly), .33).b;
#undef BsFM
float eg = ed + (a.b - .5) * lerp(.5, 1.9, down * tall) + (b.b - .5) * .6 - down * tall * .25; al *= g.ss(0., .55, eg); if (hF > 3.) { float fr = c.g * .5 + s2.r * .5, bk = s1.a * .40 + s2.a * .22 + ck * .38; if (sk > .5) { al = g.ss(0., .40, ed + (fr - .5) * .36 * tn) * g.ss(lerp(.20, .50, tn), lerp(.52, .80, tn), bk + (fr - .5) * .30 * tn) * lerp(.90, .74, tn); D = s1.a * .6 + s2.a * .4; } else al = g.ss(0., .6, eg) * g.ss(lerp(.05, .40, tn), lerp(.55, .85, tn), D) * .72; } else al *= ly > .5 ? g.ss(.12, .4, t) * .62 : 1.; float wh = saturate(g.ss(0., .42, D + down * .50 - (1. - down) * .15 + sd * .18)); float2 ws = float2(a.a - .5 + (b.a - .5) * .8, b.a - .5) * .9; float3 tg = normalize(cross(float3(0., 1., 0.), mW) + 1e-4);
Nrm = normalize(mW + tg * ws.x + float3(0., ws.y * .5, 0.)).xzy; float foam = max(wh * .97, down * .8), lt = 1.; if (hF > 3.) { foam = sk > .5 ? lerp(.55, .98, g.ss(.05, .5, tn)) : .62; lt = sk > .5 ? lerp(.74, 1.02, g.ss(.1, .9, tn)) * (.62 + .55 * g.ss(.25, .75, D)) : .50; } Rough = lerp(.12, .75, foam); Mask = al; return lerp(float3(.10, .135, .125), float3(.80, .82, .82) * (.56 + .42 * g.ss(.2, .75, D) + .16 * c.g * b.a) * lt, foam);
'''

# 田と用水路の水。浅いので底の色を混ぜた不透明の面にして、空の映り込みを出す
FLAT_PIX = FOOT + _WATER + '''
float2 Q = P.xz, s1 = BsSL(Q * .13 + Tm * @FLOW@, .13) + BsSL(Q * .37 - Tm * @FLOW@ * .6 + .4, .37) * .6, ws = s1 * @AMP@ * g.ss(140., 20., gd); ws += g.rain(Q, gd, Tm, Rain); float4 n = Fm.SampleGrad(FmSampler, Q * .07, gx.xz * .07, gy.xz * .07);
Nrm = normalize(float3(-ws.x, 1., -ws.y)).xzy; Rough = lerp(.05, .16, g.ss(10., 160., gd)); 
#undef BsWV
#undef BsTX
#undef BsSL
#undef BsWARP
return lerp(@CA@, @CB@, n.b);
'''


def flat(ca, cb, flow, amp):
    v = lambda c: 'float%d(%s)' % (len(c), ', '.join(num(x) for x in c))
    return fill(FLAT_PIX, CA=v(ca), CB=v(cb), FLOW=v(flow), AMP=amp)
