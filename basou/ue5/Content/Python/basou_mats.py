# -*- coding: utf-8 -*-
"""素材（マテリアル）と絵の取り込み。

1. 絵: ue5/Import/tex（tools/prep_tex.py が作った地面16種・ゆらぎ・波・泡）と、村づくり中に計算した図（地面の種類・海・川）
2. このゲーム専用の素材: 地面・外の山・道・石垣・水・草・粒（画素の計算は basou_hlsl.py）
3. GLB の素材: 名前を知らなくても、GLB に書いてある設定と絵から同じ見た目を作る
"""
import hashlib
import json
import os
import re
import shutil

import unreal

import basou_hlsl as H
from basou_ue import MATS, R, ROOT, TEX, UI, Mat, batches, lib, load, mask, put, run_tasks

MPC = ROOT + '/MPC_Water'
WALLS = tuple(H.WALL_KIND)
ORIGINAL = {'M_Terrain', 'M_TerrainCut', 'M_Outer', 'M_Road_asphalt', 'M_Road_concrete', 'M_Road_dirt', 'M_Road_gravel', 'M_RoadLine', 'M_River', 'M_Sea', 'M_Falls', 'M_Paddy', 'M_Ditch', 'M_Struct',
            'M_Rock', 'M_Dark', 'M_Wire', 'M_Soil', 'M_Hedge', 'M_Rice', 'M_Grass', 'M_Signs'} | {'M_Ms_' + k for k in WALLS}


class Pics(dict):
    """取り込めた絵 {名前: Texture}。どの素材がどの絵を使ったかも覚える（絵が変わった素材だけを作り直すため）"""
    def __init__(self, *a):
        super().__init__(*a)
        self.used = set()

    def __getitem__(self, k):
        self.used.add(k)
        if k not in self:
            raise KeyError('絵 %s がありません' % k)
        return dict.__getitem__(self, k)


def texture_pipeline():
    """絵の取り込み方。UE 任せにすると、2のべき乗でない大きさ（海 601×141、川 92×1292）を断られたり、
    数値の表を「凹凸の絵」「全天の絵」と見違えて直されたりするので、どれも切る"""
    p = unreal.InterchangeGenericAssetsPipeline()
    put(p, use_source_name_for_asset=True, asset_type_sub_folders=False, scene_name_sub_folder=False)
    put(p.get_editor_property('material_pipeline').get_editor_property('texture_pipeline'), import_textures=True, allow_non_power_of_two=True, detect_normal_map_texture=False, detect_long_lat_cubemap=False)
    return p


def make_textures(P, S):
    """画像の取り込み。→ {名前: Texture}"""
    out, todo = Pics(), []

    def want(src, name, kind, folder=TEX):
        if not os.path.exists(src):
            R.fail('画像がありません: ' + src)
            return
        ext = os.path.splitext(src)[1].lower()
        dst = P.st(name + ext)
        if os.path.normcase(src) != os.path.normcase(dst):
            shutil.copyfile(src, dst)
        todo.append((dst, name, kind, folder, S.digest(dst, kind)))
    tx = os.path.join(P.imp, 'tex')
    for i in range(16):
        want(os.path.join(tx, 'gnd_col_%02d.jpg' % i), 'T_gnd_c%d' % i, 'color')
        want(os.path.join(tx, 'gnd_nrm_%02d.jpg' % i), 'T_gnd_n%d' % i, 'linear')
    for n in ('noise', 'wave', 'foam'):
        want(os.path.join(tx, n + '.png'), 'T_' + n, 'linear')
    want(os.path.join(tx, 'signs.jpg'), 'T_signs', 'color')
    want(P.st('T_minimap.png'), 'T_minimap', 'ui', UI)
    want(os.path.join(P.imp, 'ui', 'logo.png'), 'T_logo', 'ui', UI)
    for f in sorted(os.listdir(P.stage)):
        n = os.path.splitext(f)[0]
        if f.startswith('T_glb_'):
            want(P.st(f), n, 'normal' if n.endswith('_nrm') else 'gl_normal' if n.endswith('_nrmgl') else 'data' if n.endswith('_orm') else 'color')
        elif f.startswith('T_map_'):
            want(P.st(f), n, 'field')
        elif f.startswith('T_raw_'):
            want(P.st(f), n, 'raw')
    for folder in (TEX, UI):
        new = [t for t in todo if t[3] == folder and not S.same(folder + '/' + t[1], t[4])]
        for b in batches(new, 24):
            old = {t[1] for t in b if lib().does_asset_exist(folder + '/' + t[1])}
            try:
                got = run_tasks([(t[0], t[1]) for t in b], folder, texture_pipeline())
            except Exception as e:
                R.fail('画像の取り込みに失敗（%s ほか）' % b[0][1], e)
                continue
            for t in b:
                a, lost = got.get(t[1]), len(R.lost)
                if a is None:
                    R.fail('画像を取り込めませんでした: ' + t[1])
                    continue
                if t[1] not in old:
                    S.newborn(folder + '/' + t[1])
                kind, C, A = t[2], unreal.TextureCompressionSettings, unreal.TextureAddress
                if kind == 'color':
                    put(a, srgb=True, compression_settings=C.TC_DEFAULT)
                elif kind in ('normal', 'gl_normal'):
                    put(a, srgb=False, compression_settings=C.TC_NORMALMAP, flip_green_channel=kind == 'gl_normal')
                elif kind == 'data':
                    put(a, srgb=False, compression_settings=C.TC_MASKS)
                elif kind in ('linear', 'field'):
                    put(a, srgb=False, compression_settings=C.TC_BC7)
                    if kind == 'field':
                        put(a, address_x=A.TA_CLAMP, address_y=A.TA_CLAMP)
                elif kind == 'raw':
                    # 数値の表。圧縮・縮小・間引きをすると値が変わるので、そのまま持つ
                    put(a, srgb=False, compression_settings=C.TC_VECTOR_DISPLACEMENTMAP, mip_gen_settings=unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS, never_stream=True, address_x=A.TA_CLAMP, address_y=A.TA_CLAMP)
                else:
                    put(a, srgb=True, lod_group=unreal.TextureGroup.TEXTUREGROUP_UI, compression_settings=C.TC_EDITOR_ICON, mip_gen_settings=unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
                if len(R.lost) > lost or not lib().save_loaded_asset(a, False):
                    R.fail('画像の設定か保存に失敗: %s（%s）' % (t[1], ' '.join(R.lost[lost:])))
                else:
                    S.set(folder + '/' + t[1], t[4])
    for t in todo:
        a = load(t[3] + '/' + t[1])
        if a is not None:
            out[t[1]] = a
    R.info('画像 %d 枚' % len(out))
    return out


def make_mpc(S):
    """C++ が毎コマ書き込む共通の数値: 波の位相8つ・雨・夜"""
    m = load(MPC)
    if m is None:
        S.newborn(MPC)
        m = unreal.AssetToolsHelpers.get_asset_tools().create_asset('MPC_Water', ROOT, unreal.MaterialParameterCollection, unreal.MaterialParameterCollectionFactoryNew())
    have = [str(x) for x in (m.get_vector_parameter_names() or [])] + [str(x) for x in (m.get_scalar_parameter_names() or [])]
    if not all(n in have for n in ('Ph0', 'Ph1', 'Rain', 'Night')):
        v, s = [], []
        for n in ('Ph0', 'Ph1'):
            v.append(put(unreal.CollectionVectorParameter(), parameter_name=unreal.Name(n), default_value=unreal.LinearColor(0, 0, 0, 0)))
        for n in ('Rain', 'Night'):
            s.append(put(unreal.CollectionScalarParameter(), parameter_name=unreal.Name(n), default_value=0.0))
        put(m, vector_parameters=v, scalar_parameters=s)
        S.newborn(MPC)            # 中の番号が変わるので、使っている素材も作り直す
        lib().save_loaded_asset(m, False)
    return m


class Site(Mat):
    """世界の位置から描く素材（地面・石垣・水）。位置・目の位置・向き・雨を Custom ノードへ渡す"""
    def __init__(self, name, mpc, T, **props):
        super().__init__(name, tangent_space_normal=False, **props)
        self.mpc, self.T = mpc, T

    def base(self):
        def flat(cls):
            e = self.n('TruncateLWC')
            return self.link(self.n(cls), e, '')
        EV = unreal.MaterialExposedViewProperty

        def view(p):
            e = self.n('ViewProperty')
            for k in ('property_', 'property'):      # 説明書では property_。実物で違ったときの備え
                try:
                    e.set_editor_property(k, p)
                    return e
                except Exception:
                    pass
            self.errors.append('ViewProperty の設定名')
            return e
        return [('WP', flat('WorldPosition')), ('CamP', flat('CameraPositionWS')), ('NW', self.n('VertexNormalWS')), ('Fov', view(EV.MEVP_TAN_HALF_FIELD_OF_VIEW)), ('Vsz', view(EV.MEVP_VIEW_SIZE)), ('Rain', self.param(self.mpc, 'Rain'))]

    def layers(self, ids):
        r = [('Nz', self.pic('Nz', self.T['T_noise']))]
        for i in ids:
            r += [('C%d' % i, self.pic('C%d' % i, self.T['T_gnd_c%d' % i], 'COLOR')), ('N%d' % i, self.pic('N%d' % i, self.T['T_gnd_n%d' % i]))]
        return r

    def raws(self, names):
        return [(a, self.pic(a, self.T[b], clamp=True)) for a, b in names]

    def time(self):
        return ('Tm', self.n('Time', override_period=True, period=3600.0))

    def lit(self, e, rough=True, ao=True):
        self.out(e, 'BASE_COLOR')
        self.out(e, 'NORMAL', 'Nrm')
        if rough:
            self.out(e, 'ROUGHNESS', 'Rough')
        if ao:
            self.out(e, 'AMBIENT_OCCLUSION', 'AO')


OUT3 = (('Nrm', 3), ('Rough', 1), ('AO', 1))


# ───────────────────────── 素材を1つずつ作る ─────────────────────────
def source_mark():
    """素材の作り方を書いた台本そのものの指紋。書き換えたら全部作り直す"""
    h = hashlib.sha1()
    for f in ('basou_ue.py', 'basou_mats.py', 'basou_hlsl.py'):
        with open(os.path.join(os.path.dirname(os.path.abspath(H.__file__)), f), 'rb') as q:
            h.update(q.read())
    return h.hexdigest()


def make_material(S, T, mark, name, about, fn):
    """素材を1つ作る。作り方も絵も前回と同じなら飛ばす。→ 'new' 'same' か、失敗なら None。
    全部うまくいったときだけ記録するので、失敗した素材は次の回にまた作る"""
    path = MATS + '/' + name
    h = hashlib.sha1(json.dumps([mark, name, about, S.stamp(MPC)], sort_keys=True).encode('utf-8')).hexdigest()
    uses = S.d['uses'].get(name)
    if uses is not None and S.same(path, h) and all(k in T and S.stamp(TEX + '/' + k) == v for k, v in uses.items()):
        return 'same'
    S.drop(path)
    T.used = set()
    if not fn():
        return None
    S.set(path, h)
    S.d['uses'][name] = {k: S.stamp(TEX + '/' + k) for k in sorted(T.used)}
    return 'new'


def site_jobs(T, mpc, water):
    """地面・外の山・道・石垣・水。→ [(名前, 作り方の材料, 作る関数)]。1つが失敗しても残りは作れるように、1素材を1つの関数にする"""
    sea, jobs = (water or {}).get('sea'), []

    def job(name, fn, *a):
        jobs.append((name, [a, water], lambda: fn(name, *a)))

    def ground(name, cut):
        m = Site(name, mpc, T, **({'blend_mode': unreal.BlendMode.BLEND_MASKED, 'two_sided': False} if cut else {}))
        ins = m.base()
        m.lit(m.code('地面', H.GROUND, ins + m.layers(H.NEAR_LAYERS) + m.raws((('W0', 'T_map_w0'), ('W1', 'T_map_w1'), ('W2', 'T_map_w2'), ('Ld', 'T_map_land'))), 3, OUT3))
        if cut:
            m.out(m.code('用水路の抜き穴', H.CUT, [ins[0]] + m.raws((('Ld', 'T_map_land'),)), 1), 'OPACITY_MASK')
        return m.finish()

    def outer(name):
        m = Site(name, mpc, T)
        m.lit(m.code('外の山', H.OUTER, m.base() + m.layers(H.FAR_LAYERS), 3, OUT3))
        return m.finish()

    def road(name, kind):
        m = Site(name, mpc, T)
        code, layer = H.road(kind)
        e = m.code('道', code, m.base() + m.layers((layer,)) + [('Uv', m.n('TextureCoordinate')), ('VC', m.vcol()[0])], 3, OUT3[:2])
        m.lit(e, ao=False)
        lift(m)
        return m.finish()

    def wall(name, kind):
        m = Site(name, mpc, T)
        m.lit(m.code('構造物', H.wall(kind, (sea or {}).get('level', -3.0)), m.base() + m.layers(H.WALL_LAYERS[kind]) + [('TW', m.n('VertexTangentWS')), ('Uv', m.n('TextureCoordinate')), ('VC', m.vcol()[0])], 3, OUT3))
        return m.finish()
    wet = [('Wv', 'T_wave'), ('Fm', 'T_foam')]

    def shallow(name, *a):
        m = Site(name, mpc, T)
        m.lit(m.code('浅い水', H.flat(*a), m.base() + [m.time()] + [(k, m.pic(k, T[t])) for k, t in wet], 3, OUT3[:2]), ao=False)
        m.out(m.c1(.5), 'SPECULAR')
        return m.finish()

    def falls(name):
        m = Site(name, mpc, T, two_sided=True, blend_mode=unreal.BlendMode.BLEND_MASKED, shading_model=unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
        e = m.code('滝', H.FALL_PIX, m.base() + [m.time(), ('Fm', m.pic('Fm', T['T_foam'])), ('Uv', m.n('TextureCoordinate')), ('VC', m.vcol()[0])], 3, OUT3[:2] + (('Mask', 1),))
        m.lit(e, ao=False)
        m.out(m.mul(e, m.c1(.5)), 'SUBSURFACE_COLOR')
        m.out(e, 'OPACITY_MASK', 'Mask')
        return m.finish()
    grid = (('S0', 'T_raw_sea0'), ('S1', 'T_raw_sea1'), ('S2', 'T_raw_sea2'))

    def deep(name, river):
        MS, st = unreal.MaterialShadingModel.MSM_SINGLE_LAYER_WATER, H.sea_struct(sea)
        m = Site(name, mpc, T, shading_model=MS, blend_mode=unreal.BlendMode.BLEND_MASKED if river else unreal.BlendMode.BLEND_OPAQUE, used_with_water=True)
        put(m.m, used_with_nanite=False)
        ph = [('Ph0', m.param(mpc, 'Ph0')), ('Ph1', m.param(mpc, 'Ph1'))]
        uv, ins = ('Uv', m.n('TextureCoordinate')), m.base()
        raw = dict(m.raws(grid + ((('R0', 'T_raw_riv0'), ('R1', 'T_raw_riv1'), ('R2', 'T_raw_riv2'), ('R3', 'T_raw_riv3')) if river else ())))
        # 水を通る光の減り方は 1m あたりで計算してある。UE は 1cm あたりで受け取る想定なので 0.01 倍（実物で濃さが違うときは素材の WaterUnit を直す）
        tail = [m.time(), ('Unit', m.scalar('WaterUnit', .01)), ('ScaK', m.scalar('WaterMilk', 2.2))] + [(k, m.pic(k, T[t])) for k, t in wet]
        outs = (('Nrm', 3), ('Rough', 1), ('Foam', 1), ('Scat', 3), ('Absb', 3), ('Spec', 1)) + ((('Mask', 1),) if river else ())
        S3 = [(k, raw[k]) for k, _ in grid]
        if river:
            k = dict(RW=water['atlas'][0], RH=water['atlas'][1])
            e = m.code('川の水面', H.fill(H.RIVER_PIX, POOL='float4(%s)' % ', '.join(H.num(q) for q in water['pool']), **k), ins + [uv] + [(q, raw[q]) for q in ('R0', 'R1', 'R2', 'R3')] + tail, 3, outs)
            w = m.code('川の高さ', st + H.fill(H.RIVER_WPO, LEVEL=sea['level'], **k), [ins[0], uv] + ph + S3 + [('R2', raw['R2'])], 3)
            m.out(e, 'OPACITY_MASK', 'Mask')
        else:
            e = m.code('海の水面', st + H.SEA_PIX, ins + [uv] + ph + S3 + tail, 3, outs)
            w = m.code('海の高さ', st + H.SEA_WPO, [ins[0], uv] + ph + S3, 3)
        m.lit(e, ao=False)
        m.out(e, 'SPECULAR', 'Spec')
        m.out(e, 'OPACITY', 'Foam')
        m.out(w, 'WORLD_POSITION_OFFSET')
        o = m.n('SingleLayerWaterMaterialOutput')
        m.link(e, o, 'Scattering Coefficients', 'Scat')
        m.link(e, o, 'Absorption Coefficients', 'Absb')
        m.link(m.scalar('WaterPhaseG', .35), o, 'PhaseG')
        return m.finish()
    job('M_Terrain', ground, False)
    job('M_TerrainCut', ground, True)
    job('M_Outer', outer)
    for kind in H.ROADS:
        job('M_Road_' + kind, road, kind)
    for kind in WALLS:
        job('M_Ms_' + kind, wall, kind)
    job('M_Paddy', shallow, (.060, .048, .030), (.10, .085, .055), (.012, .009), .05)
    job('M_Ditch', shallow, (.040, .050, .030), (.055, .062, .036), (.05, .04), .10)
    job('M_Falls', falls)
    if sea:
        job('M_Sea', deep, False)
        job('M_River', deep, True)
    return jobs


def lift(m):
    """道の帯を、遠くほど少しだけ持ち上げる（遠くでは地面との差が小さすぎて、ちらつくため）"""
    d = m.n('Clamp')
    m.link(m.add(m.mul(m.n('PixelDepth'), m.c1(.0008)), m.c1(-1.5)), d, 'Input')
    m.link(m.c1(0.0), d, 'Min')
    m.link(m.c1(40.0), d, 'Max')
    m.out(m.mul(d, m.c3((0, 0, 1))), 'WORLD_POSITION_OFFSET')


def own_jobs(T):
    """草・稲・粒など、絵の少ない素材。→ [(名前, 作り方の材料, 作る関数)]"""
    MS, BM, jobs = unreal.MaterialShadingModel, unreal.BlendMode, []

    def job(fn):
        def add(name, *a, **k):
            jobs.append((name, [a, k], lambda: fn(name, *a, **k)))
        return add

    @job
    def simple(name, rough, tint=(1, 1, 1), layer=None, tile=1.0, bump=1.0, gain=1.0, pic=None, **props):
        m = Mat(name, **props)
        base, _ = m.vcol()
        base = m.mul(base, m.vector('Tint', tint))
        if pic:
            base = m.mul(base, m.tex(T[pic]))
        if layer is not None:
            uv = m.n('TextureCoordinate', u_tiling=tile, v_tiling=tile)
            base = m.mul(base, m.mul(m.tex(T['T_gnd_c%d' % layer], uv=uv), m.c1(gain)))
            nn = m.tex(T['T_gnd_n%d' % layer], 'LINEAR_COLOR', uv)
            xy = m.mul(m.add(m.mul(mask(m, nn, 'rg'), m.c1(2.0)), m.c1(-1.0)), m.c1(bump))
            z = m.n('AppendVector')
            m.link(xy, z, 'A')
            m.link(m.c1(1.0), z, 'B')
            m.out(z, 'NORMAL')
        m.out(base, 'BASE_COLOR')
        m.out(m.scalar('Roughness', rough), 'ROUGHNESS')
        return m.finish()
    simple('M_RoadLine', .72, (.62, .62, .59), 6, gain=5.0, bump=.6)
    simple('M_Struct', .85, (1, 1, 1), 8, tile=.5, bump=.5, gain=2.2)
    simple('M_Rock', .92, (2.6, 2.6, 2.5), 4, two_sided=True)
    simple('M_Soil', .97, (3.2, 3.2, 3.0), 7, bump=1.2)
    simple('M_Hedge', .8, (4.5, 4.5, 3.6), 1, tile=2.0, bump=1.4)
    simple('M_Dark', 1.0, (.02, .02, .02))
    simple('M_Wire', .7)
    simple('M_Signs', .72, pic='T_signs')
    simple('M_Burnt', .95, (.035, .03, .028))

    # 稲・草: 風でゆれる
    @job
    def blade(name, sway):
        m = Mat(name, two_sided=True, shading_model=MS.MSM_TWO_SIDED_FOLIAGE)
        c, _ = m.vcol()
        c = m.mul(c, m.vector('Tint', (1, 1, 1)))
        m.out(c, 'BASE_COLOR')
        m.out(m.mul(c, m.c3((.9, 1.0, .35))), 'SUBSURFACE_COLOR')
        m.out(m.c1(.62), 'ROUGHNESS')
        m.out(m.c1(.25), 'SPECULAR')
        h = mask(m, m.n('TextureCoordinate'), 'g')
        m.out(m.mul(m.mul(wind(m), m.mul(h, h)), m.c1(sway)), 'WORLD_POSITION_OFFSET')
        return m.finish()
    blade('M_Rice', 7.0)
    blade('M_Grass', 5.0)

    # 効果（煙・火花など）。小さな球や板に貼る
    @job
    def fx(name, col, opacity=1.0, glow=0.0, rough=.7):
        see = opacity < 1.0
        m = Mat(name, two_sided=True, blend_mode=BM.BLEND_TRANSLUCENT if see else BM.BLEND_OPAQUE, shading_model=MS.MSM_UNLIT if glow else MS.MSM_DEFAULT_LIT)
        c = m.vector('Tint', col)
        if glow:
            m.out(m.mul(c, m.c1(glow)), 'EMISSIVE_COLOR')
        else:
            m.out(c, 'BASE_COLOR')
            m.out(m.c1(rough), 'ROUGHNESS')
        if see:
            put(m.m, used_with_nanite=False)
            # 球のふちほど薄くして、もやに見せる
            f = m.n('Fresnel')
            i = m.n('OneMinus')
            m.link(f, i, 'Input')
            m.out(m.mul(i, m.scalar('Opacity', opacity)), 'OPACITY')
        return m.finish()
    fx('M_FxDust', (.42, .34, .24), .35)
    fx('M_FxSmoke', (.16, .16, .17), .45)
    fx('M_FxFire', (1.0, .30, .05), .75, 14.0)
    fx('M_FxSpark', (1.0, .72, .28), 1.0, 30.0)
    fx('M_FxWater', (.62, .72, .78), .45, rough=.1)
    fx('M_FxRain', (.78, .84, .88), .34, rough=.2)
    fx('M_FxMist', (.86, .90, .92), .13)
    fx('M_FxFoam', (.90, .94, .95), .8, rough=.6)
    fx('M_FxLeaf', (.10, .22, .04))
    fx('M_FxWood', (.30, .20, .11))
    fx('M_FxGlass', (.62, .74, .76), .6, rough=.05)
    fx('M_FxAlarm', (1.0, .10, .03), 1.0, 14.0)
    fx('M_FxStar', (1.0, .80, .15), 1.0, 6.0)
    fx('M_FxConfetti', (.85, .16, .30), 1.0)
    fx('M_FxMud', (.10, .07, .045), 1.0, rough=.35)
    fx('M_FxSoup', (.52, .27, .10), 1.0, rough=.2)
    return jobs


def wind(m, amp=(1.0, .55, -.12)):
    """村をわたる風。場所ごとに少し遅れて揺れる"""
    wp = m.n('WorldPosition')
    ph = m.add(m.mul(m.n('Time'), m.c1(.42)), m.add(m.mul(mask(m, wp, 'r'), m.c1(.0011)), m.mul(mask(m, wp, 'g'), m.c1(.0017))))
    s = m.n('Sine')
    m.link(ph, s, 'Input')
    return m.mul(m.add(s, m.c1(.35)), m.c3(amp))


# 窓は「1軒の、同じ階の、同じ向きの壁」ごとにまとめて灯る（web版 inst.js と同じ割り振りと色）。
# Wall=壁ごとの値（形を作るとき頂点の透明度へ焼き込む。0=白い明かりで必ず点く部屋、1=電球の色で必ず点く部屋。basou_glb.bake_windows）、House=置いた1軒ごとの値
WINDOW = '''
float some = step(.05, Wall) * step(Wall, .95), h = some * frac((Wall - .1) / .8 + House), on = step(h, .62) * Night;
return Base * (Wall < .05 ? float3(1., .93, .78) : float3(1., .62, .28)) * on * Gain + float3(.05, .033, .016) * on * Gain * some;
'''


def make_glb_material(name, d, T, mpc=None):
    """GLBに書いてある素材の設定から、同じ見た目の素材を作る。
    名前は手がかりにだけ使う（leaf=葉の透け・window=窓明かり・lamp=灯り）。知らない名前でも、絵と数値だけで仕上がる"""
    low, kind = name.lower(), d['kind']
    cut, see = kind == 'cut', kind == 'see'
    human = bool(d.get('human'))
    leaf = not human and not see and bool(re.search('leaf|foliage|needle|grass|fern|petal', low)) and (cut or d.get('two_sided'))
    coat = float(d.get('coat') or 0) if not (leaf or see or cut) else 0.0
    BM, MS = unreal.BlendMode, unreal.MaterialShadingModel
    lack = [d[k] for k in ('t_base', 't_orm', 't_normal', 't_emissive') if d.get(k) and d[k] not in T]
    if lack or d.get('lack'):
        raise KeyError('絵がありません: ' + ' '.join(lack + (d.get('lack') or [])))
    m = Mat(name, two_sided=bool(d['two_sided']) or leaf, blend_mode=BM.BLEND_TRANSLUCENT if see else BM.BLEND_MASKED if cut else BM.BLEND_OPAQUE,
            shading_model=MS.MSM_TWO_SIDED_FOLIAGE if leaf else MS.MSM_CLEAR_COAT if coat > .02 else MS.MSM_DEFAULT_LIT, used_with_skeletal_mesh=True)
    if see:
        put(m.m, used_with_nanite=False, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    if coat > .02:
        m.packed()
        m.out(m.scalar('Coat', coat), 'CLEAR_COAT')
        m.out(m.scalar('CoatRoughness', float(d.get('coat_rough') or .03)), 'CLEAR_COAT_ROUGHNESS')
    uv = None
    q = d.get('uv') or [1, 1, 0, 0]
    if list(q) != [1, 1, 0, 0]:
        uv = m.n('TextureCoordinate', u_tiling=float(q[0]), v_tiling=float(q[1]))
        if q[2] or q[3]:
            o = m.n('AppendVector')
            m.link(m.c1(q[2]), o, 'A')
            m.link(m.c1(q[3]), o, 'B')
            uv = m.add(uv, o)
    pic = lambda key, k='COLOR': m.tex(T[d[key]], k, uv)
    base, vc = m.vcol()
    base = m.mul(base, m.vector('Tint', d['color']))
    if d.get('t_base') in T:
        t = pic('t_base')
        base = m.mul(base, t)
        if cut:
            put(m.m, opacity_mask_clip_value=float(d.get('cutoff') or .5))
            m.out(m.mul(t, m.c1(d['color'][3] if len(d['color']) > 3 else 1.0), 'A'), 'OPACITY_MASK')
    elif cut:
        m.out(vc, 'OPACITY_MASK', 'A')
    m.out(base, 'BASE_COLOR')
    if leaf:
        m.out(m.mul(base, m.c3((.8, .95, .35))), 'SUBSURFACE_COLOR')
        m.out(m.c1(.2), 'SPECULAR')
        m.out(m.mul(wind(m), m.c1(3.2)), 'WORLD_POSITION_OFFSET')
        put(m.m, max_world_position_offset_displacement=8.0)
    elif d.get('spec') is not None and abs(float(d['spec']) - 1.0) > .01:
        m.out(m.c1(.5 * float(d['spec'])), 'SPECULAR')
    rough, metal = m.scalar('Roughness', d['rough']), m.scalar('Metallic', d['metal'])
    if d.get('t_orm') in T:
        o = pic('t_orm', 'MASKS')
        rough = m.mul(rough, o, bo='G')
        if human:      # 人物の絵は 赤=肌の場所 緑=粗さ 青=くぼみ（照り返しを抑える強さ）。青は金属ではない
            i = m.n('OneMinus')
            m.link(o, i, '', 'B')
            m.out(m.mul(m.c1(.5), i), 'SPECULAR')
        else:
            metal = m.mul(metal, o, bo='B')
    m.out(rough, 'ROUGHNESS')
    m.out(metal, 'METALLIC')
    if d.get('t_normal') in T:
        n, k = pic('t_normal', 'NORMAL'), float(d.get('bump') if d.get('bump') is not None else 1.0)
        m.out(n if abs(k - 1) < .01 else m.mul(n, m.c3((k, k, 1.0))), 'NORMAL')
    e = d['emissive']
    if 'window' in low and mpc is not None and not see:
        m.out(m.code('窓の灯り', WINDOW, [('Wall', (vc, 'A')), ('House', m.n('PerInstanceRandom')), ('Base', base), ('Night', m.param(mpc, 'Night')), ('Gain', m.scalar('WindowGlow', 6.0))], 3), 'EMISSIVE_COLOR')
    elif 'lampsign' in low and mpc is not None:      # 自動販売機の見出しや見本: 絵が読める明るさで光らせる
        m.out(m.mul(base, m.mul(m.param(mpc, 'Night'), m.scalar('SignGlow', 1.3))), 'EMISSIVE_COLOR')
    elif 'lamp' in low and mpc is not None:
        m.out(m.mul(base, m.add(m.c1(.02), m.mul(m.param(mpc, 'Night'), m.scalar('LampGlow', 14.0)))), 'EMISSIVE_COLOR')
    elif max(e) > 0:
        k = float(d['emissive_strength'])
        c = m.vector('Emissive', [e[0] * k, e[1] * k, e[2] * k, 1])
        m.out(m.mul(c, pic('t_emissive')) if d.get('t_emissive') in T else c, 'EMISSIVE_COLOR')
    if see:
        m.out(m.scalar('Opacity', min(.9, max(.12, d['color'][3] if len(d['color']) > 3 else .4))), 'OPACITY')
    return m.finish()
