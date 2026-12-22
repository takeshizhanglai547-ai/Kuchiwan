# -*- coding: utf-8 -*-
"""婆走 -BASOU- UE5.9 村づくり

data/*.json と assets/ の GLB から、素材・モデル・音・マップを作る。何度実行しても同じ結果になる（前回と同じ物は飛ばす）。

動かし方（どちらでも同じ）
 ・SETUP_WINDOWS.bat から（UnrealEditor-Cmd.exe … -run=pythonscript -script=…）
 ・エディターを開いた状態で  下の入力欄を「Python」にして  import basou_build; basou_build.main()
結果は  Saved/BasouBuild/村づくり報告.txt  に日本語で残る。1つの作業が失敗しても残りは続ける。

※ この台本は UE5.9 の実機で動かして確かめたものではない。公開されている Python API の説明書（5.8版の頁）と照らし合わせて書き、
   UEの外で動く部分（形の計算・ファイルの分割）だけを ue5/tests/test_python.py で試してある。
"""
import hashlib
import json
import math
import os
import shutil
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else os.path.join(os.getcwd(), 'Content', 'Python')
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import unreal  # noqa: E402
import basou_geo as geo  # noqa: E402
import basou_glb as glb  # noqa: E402
import basou_wav as wav  # noqa: E402

ROOT = '/Game/Basou'
MODELS, MATS, TEX, UI, AUDIO, CHARS, ANIMS, MAPS = [ROOT + '/' + n for n in ('Models', 'Materials', 'Textures', 'UI', 'Audio', 'Chars', 'Anims', 'Maps')]
LEVEL = MAPS + '/L_Basou'
TAG = 'BasouAuto'
VERSION = 3            # 作り方を変えたら増やす（前回の結果を使い回さない）

# 名前 → [壊れ方, 重さkg]。壊れ方は C++ の SetBreakable と同じ（glass=割れる wood=砕ける light=転がる）
BREAK = {
    'cone': ('light', 2), 'gomi_bag': ('light', 4), 'bucket': ('light', 1.5), 'crate': ('light', 6), 'planter': ('pot', 7), 'bonsai': ('pot', 5), 'melon_box': ('light', 9),
    'tire': ('light', 9), 'barricade': ('light', 14), 'drum': ('light', 22), 'goal_gate': ('light', 2), 'kakashi': ('light', 8), 'laundry': ('light', 5), 'bamboo_pole': ('light', 8),
    'signboard': ('light', 14), 'busstop': ('light', 30), 'bench': ('light', 24), 'curve_mirror': ('light', 40), 'jihanki': ('light', 90), 'post': ('light', 100), 'gomi_net': ('light', 60),
    'mujin': ('wood', 40), 'lpgas': ('light', 70), 'lantern': ('light', 100), 'haystack': ('light', 40), 'fence': ('wood', 30), 'chochin': ('light', 1), 'stall': ('wood', 90),
    'saisen': ('light', 70), 'taiko': ('light', 35), 'tea_set': ('pot', 1), 'blockwall': ('tile', 100), 'hedge': ('wood', 45), 'bush': ('wood', 20), 'susuki': ('wood', 5), 'persimmon': ('wood', 90),
    'greenhouse': ('glass', 100), 'guardrail': ('light', 100), 'flower_a': ('wood', 2), 'flower_b': ('wood', 2), 'cabbage': ('wood', 2), 'daikon_plant': ('wood', 2), 'negi': ('wood', 2)}
NO_COLLIDE = ('susuki', 'flower_a', 'flower_b', 'cabbage', 'daikon_plant', 'negi', 'grass_tuft', 'chochin', 'tea_set', 'bush', 'rice_patch', 'grass_patch')
ORIGINAL = {'M_Terrain', 'M_Outer', 'M_Road_asphalt', 'M_Road_concrete', 'M_Road_dirt', 'M_Road_gravel', 'M_RoadLine', 'M_River', 'M_Paddy', 'M_Falls', 'M_Struct',
            'M_Rock', 'M_Dark', 'M_Wire', 'M_Soil', 'M_Hedge', 'M_Rice', 'M_Grass'}


# ───────────────────────── 記録 ─────────────────────────
class Report:
    def __init__(self):
        self.t0 = time.time()
        self.ok, self.bad, self.note = [], [], []

    def info(self, s):
        self.ok.append(s)
        unreal.log('[婆走] ' + s)

    def warn(self, s):
        if s not in self.note:
            self.note.append(s)
            unreal.log_warning('[婆走] ' + s)

    def fail(self, s, e=None):
        self.bad.append(s + ('  … ' + str(e) if e else ''))
        unreal.log_error('[婆走] ' + self.bad[-1])
        if e:
            unreal.log_error(traceback.format_exc())

    def write(self, path, finished):
        a = ['婆走 -BASOU- 村づくり報告', '状態: ' + ('完了' if finished and not self.bad else '一部失敗（下の「失敗」を見てください）' if finished else '途中で止まりました'),
             'かかった時間: %d 秒' % (time.time() - self.t0), '', '■ できたこと'] + ['  ・' + s for s in self.ok]
        a += ['', '■ 失敗（%d件）' % len(self.bad)] + (['  ×' + s for s in self.bad] or ['  なし'])
        a += ['', '■ 気づいたこと（遊ぶのには差し支えない）'] + (['  ・' + s for s in self.note] or ['  なし'])
        if self.bad:
            a += ['', '失敗があるときは、PROMPTS_JA.md の「村づくりの失敗を直してもらう」を Claude Code に貼り、このファイルも見せてください。']
        a += ['', 'RESULT=' + ('OK' if finished and not self.bad else 'PARTIAL' if finished else 'ABORT')]
        with open(path, 'w', encoding='utf-8-sig') as f:
            f.write('\n'.join(a) + '\n')


R = Report()


def put(obj, **props):
    """設定を1つずつ入れる。名前が版で変わっていても、そこだけ飛ばして続ける"""
    for k, v in props.items():
        try:
            obj.set_editor_property(k, v)
        except Exception as e:
            R.warn('設定「%s」が見つかりません（%s）: %s' % (k, type(obj).__name__, str(e).split('\n')[0][:120]))
    return obj


def lib():
    return unreal.EditorAssetLibrary


def load(path):
    return lib().load_asset(path) if lib().does_asset_exist(path) else None


def sub(cls):
    return unreal.get_editor_subsystem(cls)


class Paths:
    def __init__(self):
        full = unreal.Paths.convert_relative_path_to_full
        self.project = os.path.normpath(full(unreal.Paths.project_dir()))
        self.repo = os.path.normpath(os.environ.get('BASOU_REPO') or os.path.join(self.project, '..'))
        self.data = os.path.join(self.project, 'Content', 'Data')
        self.assets = os.path.join(self.repo, 'assets')
        self.imp = os.path.join(self.project, 'Import')
        self.out = os.path.join(self.project, 'Saved', 'BasouBuild')
        self.stage = os.path.join(self.out, 'stage')
        for d in (self.data, self.stage):
            os.makedirs(d, exist_ok=True)

    def st(self, name):
        return os.path.join(self.stage, name)


class State:
    """前回取り込んだ中身の指紋。変わっていない物は取り込み直さない"""
    def __init__(self, path):
        self.path, self.d = path, {}
        try:
            with open(path, encoding='utf-8') as f:
                d = json.load(f)
            if d.get('version') == VERSION:
                self.d = d
        except (OSError, ValueError):
            pass
        self.d['version'] = VERSION
        self.d.setdefault('files', {})

    @staticmethod
    def digest(path, extra=''):
        h = hashlib.sha1(extra.encode('utf-8'))
        with open(path, 'rb') as f:
            h.update(f.read())
        return h.hexdigest()

    def same(self, asset, h):
        return self.d['files'].get(asset) == h and lib().does_asset_exist(asset)

    def set(self, asset, h):
        self.d['files'][asset] = h

    def save(self):
        with open(self.path, 'w', encoding='utf-8') as f:
            json.dump(self.d, f)


# ───────────────────────── 取り込み ─────────────────────────
def static_pipeline(nanite):
    """静的メッシュ用の取り込み設定。素材は自前で作るので読み込まない"""
    p = unreal.InterchangeGenericAssetsPipeline()
    put(p, use_source_name_for_asset=True, asset_type_sub_folders=False, scene_name_sub_folder=False)
    put(p.get_editor_property('mesh_pipeline'), import_static_meshes=True, import_skeletal_meshes=False, combine_static_meshes=True, build_nanite=nanite, collision=False, import_collision=False, generate_lightmap_u_vs=False)
    put(p.get_editor_property('common_meshes_properties'), vertex_color_import_option=unreal.InterchangeVertexColorImportOption.IVCIO_REPLACE, recompute_normals=False, recompute_tangents=True, use_full_precision_u_vs=True)
    m = p.get_editor_property('material_pipeline')
    put(m, import_materials=False)
    put(m.get_editor_property('texture_pipeline'), import_textures=False)
    put(p.get_editor_property('animation_pipeline'), import_animations=False)
    return p


def skeletal_pipeline(skeleton, name=None, anim_only=False):
    p = unreal.InterchangeGenericAssetsPipeline()
    put(p, use_source_name_for_asset=not anim_only, asset_type_sub_folders=False, scene_name_sub_folder=False)
    put(p.get_editor_property('mesh_pipeline'), import_static_meshes=False, import_skeletal_meshes=not anim_only, create_physics_asset=True, import_morph_targets=True)
    put(p.get_editor_property('common_meshes_properties'), vertex_color_import_option=unreal.InterchangeVertexColorImportOption.IVCIO_REPLACE)
    put(p.get_editor_property('animation_pipeline'), import_animations=True)
    if anim_only:
        put(p.get_editor_property('material_pipeline'), import_materials=False)
        put(p.get_editor_property('common_skeletal_meshes_and_animations_properties'), import_only_animations=True)
    if skeleton:
        put(p.get_editor_property('common_skeletal_meshes_and_animations_properties'), skeleton=skeleton)
    return p


def run_tasks(files, folder, pipeline=None):
    """[(ファイル, アセット名)] をまとめて取り込む。→ {アセット名: アセット}"""
    tasks = []
    for path, name in files:
        t = unreal.AssetImportTask()
        put(t, filename=path, destination_path=folder, destination_name=name, automated=True, replace_existing=True, replace_existing_settings=True, save=False)
        put(t, async_=False)
        if pipeline is not None:
            o = unreal.InterchangePipelineStackOverride()
            o.add_pipeline(pipeline)
            put(t, options=o)
        tasks.append(t)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)
    out = {}
    for t, (path, name) in zip(tasks, files):
        a = load(folder + '/' + name)
        if a is None:
            # 名前が期待と違うときは、できた物を見つけて付け直す
            for q in list(t.get_editor_property('imported_object_paths') or []):
                q = str(q)
                o = lib().load_asset(q)
                if o is not None and isinstance(o, (unreal.StaticMesh, unreal.Texture, unreal.SoundWave)):
                    if lib().rename_asset(q.split('.')[0], folder + '/' + name):
                        a = load(folder + '/' + name)
                    break
        if a is not None:
            out[name] = a
    return out


def batches(a, n):
    for i in range(0, len(a), n):
        yield a[i:i + n]


# ───────────────────────── 素材（マテリアル） ─────────────────────────
class Mat:
    """マテリアルを部品をつないで組み立てる。入力の名前は版で少し違うことがあるので、実物に聞いて合わせる"""
    def __init__(self, name, **props):
        self.path, self.name, self.errors = MATS + '/' + name, name, []
        self.L = unreal.MaterialEditingLibrary
        m = load(self.path)
        if m is None:
            m = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, MATS, unreal.Material, unreal.MaterialFactoryNew())
        else:
            self.L.delete_all_material_expressions(m)
        self.m, self.k = m, 0
        put(m, two_sided=False, blend_mode=unreal.BlendMode.BLEND_OPAQUE)
        put(m, used_with_nanite=True, used_with_instanced_static_meshes=True)
        put(m, **props)

    def n(self, cls, **props):
        self.k += 1
        e = self.L.create_material_expression(self.m, getattr(unreal, 'MaterialExpression' + cls), -300 * (1 + self.k // 6), 160 * (self.k % 6))
        return put(e, **props)

    def link(self, a, b, pin='', out=''):
        """a の出力 out を、b の入力 pin へ"""
        names = [pin]
        if pin:
            try:
                real = [str(x) for x in self.L.get_material_expression_input_names(b)]
                hit = [r for r in real if r.lower() == pin.lower()] or [r for r in real if r.lower().startswith(pin.lower()[:3])]
                names = hit + names
            except Exception:
                pass
        if pin in ('Input', 'Coordinate', 'Coordinates', 'UVs'):
            names.append('')            # どれも1番目の入力。空の名前は「1番目」を意味する
        for q in names:
            if self.L.connect_material_expressions(a, out, b, q):
                return b
        self.errors.append('%s の入力 %s' % (type(b).__name__, pin))
        return b

    def out(self, a, prop, out=''):
        if not self.L.connect_material_property(a, out, getattr(unreal.MaterialProperty, 'MP_' + prop)):
            self.errors.append('出力 ' + prop)

    # よく使う組み合わせ
    def c3(self, c):
        return self.n('Constant3Vector', constant=unreal.LinearColor(c[0], c[1], c[2], 1.0))

    def c1(self, v):
        return self.n('Constant', r=float(v))

    def scalar(self, name, v):
        return self.n('ScalarParameter', parameter_name=name, default_value=float(v))

    def vector(self, name, c):
        return self.n('VectorParameter', parameter_name=name, default_value=unreal.LinearColor(c[0], c[1], c[2], c[3] if len(c) > 3 else 1.0))

    def two(self, cls, a, b, ao='', bo=''):
        e = self.n(cls)
        self.link(a, e, 'A', ao)
        return self.link(b, e, 'B', bo)

    def mul(self, a, b, ao='', bo=''):
        return self.two('Multiply', a, b, ao, bo)

    def add(self, a, b):
        return self.two('Add', a, b)

    def lerp(self, a, b, t, to=''):
        e = self.two('LinearInterpolate', a, b)
        return self.link(t, e, 'Alpha', to)

    def vcol(self):
        """頂点の色。UEは取り込み時に「見た目の明るさ」へ直して持つので、2乗して光の計算用に戻す。
        全体が暗すぎる・明るすぎるときは VtxGamma を 1→0 にすると、戻さずそのまま使う"""
        v = self.n('VertexColor')
        return self.lerp(v, self.mul(v, v), self.scalar('VtxGamma', 1.0)), v

    def tex(self, t, kind='COLOR', uv=None, shared=False):
        e = self.n('TextureSample', texture=t, sampler_type=getattr(unreal.MaterialSamplerType, 'SAMPLERTYPE_' + kind))
        if shared:
            put(e, sampler_source=unreal.SamplerSourceMode.SSM_WRAP_WORLD_GROUP_SETTINGS)
        if uv is not None:
            self.link(uv, e, 'UVs' if self._has(e, 'UVs') else 'Coordinates')
        return e

    def _has(self, e, name):
        try:
            return name.lower() in [str(x).lower() for x in self.L.get_material_expression_input_names(e)]
        except Exception:
            return True

    def finish(self):
        r = self.L.recompile_material(self.m)
        try:
            self.errors += [str(x)[:160] for x in (r or [])]
        except TypeError:
            pass
        lib().save_loaded_asset(self.m, False)
        if self.errors:
            R.warn('素材 %s に気になる点: %s' % (self.name, ' / '.join(self.errors[:4])))
        return self.m


def mask(m, a, ch, src=''):
    e = m.n('ComponentMask', r='r' in ch, g='g' in ch, b='b' in ch, a='a' in ch)
    return m.link(a, e, '', src)


def make_textures(P, S):
    """画像の取り込み。→ {名前: Texture}"""
    out, todo = {}, []

    def want(src, name, kind, folder=TEX):
        if not os.path.exists(src):
            R.warn('画像がありません: ' + src)
            return
        ext = os.path.splitext(src)[1].lower()
        dst = P.st(name + ext)
        if os.path.normcase(src) != os.path.normcase(dst):
            shutil.copyfile(src, dst)
        todo.append((dst, name, kind, folder, S.digest(dst, kind)))
    tx = os.path.join(P.imp, 'tex')
    for n in ('grass', 'weed', 'dirt', 'gravel', 'rock', 'forest', 'asphalt', 'soil'):
        want(os.path.join(tx, 'ground_%s.jpg' % n), 'T_ground_' + n, 'color')
        want(os.path.join(tx, 'ground_%s_n.png' % n), 'T_ground_%s_n' % n, 'normal')
    want(P.st('T_splat0.png'), 'T_splat0', 'data')
    want(P.st('T_splat1.png'), 'T_splat1', 'data')
    want(P.st('T_water_n.png'), 'T_water_n', 'normal')
    want(P.st('T_minimap.png'), 'T_minimap', 'ui', UI)
    want(os.path.join(P.imp, 'ui', 'logo.png'), 'T_logo', 'ui', UI)
    for f in sorted(os.listdir(P.stage)):
        if f.startswith('T_glb_'):
            k = 'normal' if '_nrm.' in f else 'gl_normal' if '_nrmgl.' in f else 'data' if '_orm.' in f else 'color'
            want(P.st(f), os.path.splitext(f)[0], k)
    for folder in (TEX, UI):
        new = [t for t in todo if t[3] == folder and not S.same(folder + '/' + t[1], t[4])]
        for b in batches(new, 24):
            got = run_tasks([(t[0], t[1]) for t in b], folder)
            for t in b:
                a = got.get(t[1])
                if a is None:
                    R.fail('画像を取り込めませんでした: ' + t[1])
                    continue
                kind, C = t[2], unreal.TextureCompressionSettings
                if kind == 'color':
                    put(a, srgb=True, compression_settings=C.TC_DEFAULT)
                elif kind in ('normal', 'gl_normal'):
                    put(a, srgb=False, compression_settings=C.TC_NORMALMAP, flip_green_channel=kind == 'gl_normal')
                elif kind == 'data':
                    put(a, srgb=False, compression_settings=C.TC_MASKS)
                else:
                    put(a, srgb=True, lod_group=unreal.TextureGroup.TEXTUREGROUP_UI, compression_settings=C.TC_EDITOR_ICON, mip_gen_settings=unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
                lib().save_loaded_asset(a, False)
                S.set(folder + '/' + t[1], t[4])
    for t in todo:
        a = load(t[3] + '/' + t[1])
        if a is not None:
            out[t[1]] = a
    R.info('画像 %d 枚' % len(out))
    return out


def make_own_materials(T):
    """村の地面・道・水・草など、このゲーム専用の素材"""
    MS, BM = unreal.MaterialShadingModel, unreal.BlendMode
    made = []

    def simple(name, rough, tint=(1, 1, 1), t=None, tn=None, tile=1.0, bump=1.0, metal=0.0, tex_gain=1.0, **props):
        m = Mat(name, **props)
        base, _ = m.vcol()
        base = m.mul(base, m.vector('Tint', tint))
        uv = m.n('TextureCoordinate', u_tiling=tile, v_tiling=tile)
        if t in T:
            base = m.mul(base, m.mul(m.tex(T[t], uv=uv), m.c1(tex_gain)))
        if tn in T:
            nn = m.tex(T[tn], 'NORMAL', uv)
            m.out(m.lerp(m.c3((0, 0, 1)), nn, m.c1(bump)) if bump != 1.0 else nn, 'NORMAL')
        m.out(base, 'BASE_COLOR')
        m.out(m.scalar('Roughness', rough), 'ROUGHNESS')
        m.out(m.c1(metal), 'METALLIC')
        made.append(name)
        return m
    # 道・土・構造物。素材の絵は「道の長さ2.2mで1枚」になるよう形のほうに書いてある
    simple('M_Road_asphalt', .87, (.92, .93, .96), 'T_ground_asphalt', 'T_ground_asphalt_n').finish()
    simple('M_Road_concrete', .86, (1.75, 1.7, 1.58), 'T_ground_asphalt', 'T_ground_asphalt_n', bump=.6).finish()
    simple('M_Road_dirt', .96, (1.0, .97, .9), 'T_ground_dirt', 'T_ground_dirt_n').finish()
    simple('M_Road_gravel', .93, (.98, .96, .9), 'T_ground_gravel', 'T_ground_gravel_n').finish()
    simple('M_RoadLine', .72, (.62, .62, .59), 'T_ground_asphalt', None, tex_gain=5.0).finish()
    simple('M_Struct', .85, (1, 1, 1), 'T_ground_asphalt', 'T_ground_asphalt_n', tile=.5, bump=.5, tex_gain=6.0).finish()
    simple('M_Rock', .92, (2.6, 2.6, 2.5), 'T_ground_rock', 'T_ground_rock_n', two_sided=True).finish()
    simple('M_Soil', .97, (3.2, 3.2, 3.0), 'T_ground_soil', 'T_ground_soil_n').finish()
    simple('M_Hedge', .8, (4.5, 4.5, 3.6), 'T_ground_weed', 'T_ground_forest_n', tile=2.0).finish()
    simple('M_Dark', 1.0, (.02, .02, .02)).finish()
    simple('M_Wire', .7).finish()
    simple('M_Outer', 1.0, (4.2, 4.2, 4.0), 'T_ground_forest', None).finish()
    simple('M_Burnt', .95, (.035, .03, .028)).finish()

    # 地面: 8種類の絵を、混ぜ具合の絵2枚で重ねる。残りが草
    m = Mat('M_Terrain')
    wp = m.n('WorldPosition')
    xy = mask(m, wp, 'rg')
    uv = m.n('TextureCoordinate')
    suv = m.two('Add', m.mul(xy, m.c1(1.0 / 102400.0)), m.c1(.5))
    if 'T_splat0' in T and 'T_splat1' in T:
        s0, s1 = m.tex(T['T_splat0'], 'MASKS', suv), m.tex(T['T_splat1'], 'MASKS', suv)
        lay = lambda n: (m.tex(T['T_ground_' + n], 'COLOR', uv, True), m.tex(T['T_ground_%s_n' % n], 'NORMAL', uv, True))
        g, w = lay('grass'), lay('weed')
        # 草と雑草は、大きなゆらぎで混ぜる（同じ模様の繰り返しを隠す）
        big = m.tex(T['T_ground_grass'], 'COLOR', m.mul(xy, m.c1(1.0 / 2300.0)), True)
        t = m.n('Clamp')
        m.link(m.mul(big, m.c1(5.0), 'G'), t, 'Input')
        col, nor = m.lerp(g[0], w[0], t), m.lerp(g[1], w[1], t)
        for sm, ch, n in ((s0, 'R', 'forest'), (s0, 'G', 'rock'), (s0, 'B', 'dirt'), (s1, 'R', 'gravel'), (s1, 'G', 'asphalt'), (s1, 'B', 'soil')):
            c, q = lay(n)
            col, nor = m.lerp(col, c, sm, ch), m.lerp(nor, q, sm, ch)
        v, _ = m.vcol()
        m.out(m.mul(m.mul(col, v), m.c1(2.0)), 'BASE_COLOR')
        m.out(nor, 'NORMAL')
    else:
        m.out(m.c3((.08, .13, .035)), 'BASE_COLOR')
    m.out(m.scalar('Roughness', .94), 'ROUGHNESS')
    m.finish()

    # 水: 不透明＋つるつる＋流れるさざ波。Lumen の映り込みがいちばん安定する作り
    def water(name, col, rough, speed, flat, tile=1.0, **props):
        m = Mat(name, **props)
        if 'T_water_n' in T:
            ns = []
            for k, (sx, sy, tl) in enumerate(((.02, speed, tile), (-.013, speed * .55, tile * 2.7))):
                pan = m.n('Panner', speed_x=sx, speed_y=sy)
                m.link(m.n('TextureCoordinate', u_tiling=tl, v_tiling=tl), pan, 'Coordinate')
                ns.append(m.tex(T['T_water_n'], 'NORMAL', pan))
            m.out(m.lerp(m.lerp(ns[0], ns[1], m.c1(.5)), m.c3((0, 0, 1)), m.c1(flat)), 'NORMAL')
        m.out(m.vector('Tint', col), 'BASE_COLOR')
        m.out(m.scalar('Roughness', rough), 'ROUGHNESS')
        m.out(m.c1(.4), 'SPECULAR')
        m.finish()
    water('M_River', (.022, .046, .036), .05, -.06, .45)
    water('M_Paddy', (.030, .034, .020), .04, .012, .82)
    water('M_Falls', (.62, .70, .72), .35, .9, .1, two_sided=True)

    # 稲・草: 風でゆれる
    def blade(name, sway):
        m = Mat(name, two_sided=True, shading_model=MS.MSM_TWO_SIDED_FOLIAGE)
        c, _ = m.vcol()
        c = m.mul(c, m.vector('Tint', (1, 1, 1)))
        m.out(c, 'BASE_COLOR')
        m.out(m.mul(c, m.c3((.9, 1.0, .35))), 'SUBSURFACE_COLOR')
        m.out(m.c1(.62), 'ROUGHNESS')
        m.out(m.c1(.25), 'SPECULAR')
        wp = m.n('WorldPosition')
        ph = m.add(m.mul(m.n('Time'), m.c1(.42)), m.add(m.mul(mask(m, wp, 'r'), m.c1(.0011)), m.mul(mask(m, wp, 'g'), m.c1(.0017))))
        s = m.n('Sine')
        m.link(ph, s, 'Input')
        h = mask(m, m.n('TextureCoordinate'), 'g')
        k = m.mul(m.mul(m.add(s, m.c1(.35)), m.mul(h, h)), m.c1(sway))
        m.out(m.mul(k, m.c3((1.0, .55, -.12))), 'WORLD_POSITION_OFFSET')
        m.finish()
    blade('M_Rice', 7.0)
    blade('M_Grass', 5.0)

    # 効果（煙・火花など）。小さな球や板に貼る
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
        m.finish()
    fx('M_FxDust', (.42, .34, .24), .35)
    fx('M_FxSmoke', (.16, .16, .17), .45)
    fx('M_FxFire', (1.0, .30, .05), .75, 14.0)
    fx('M_FxSpark', (1.0, .72, .28), 1.0, 30.0)
    fx('M_FxWater', (.62, .72, .78), .45, rough=.1)
    fx('M_FxLeaf', (.10, .22, .04))
    fx('M_FxWood', (.30, .20, .11))
    fx('M_FxGlass', (.62, .74, .76), .6, rough=.05)
    fx('M_FxStar', (1.0, .80, .15), 1.0, 6.0)
    fx('M_FxConfetti', (.85, .16, .30), 1.0)
    fx('M_FxMud', (.10, .07, .045), 1.0, rough=.35)
    fx('M_FxSoup', (.52, .27, .10), 1.0, rough=.2)
    R.info('このゲーム専用の素材を作りました')


def make_glb_material(name, d, T):
    """GLBに書いてある素材の設定から、同じ見た目の素材を作る"""
    alpha = d['alpha']
    leaf = not d.get('human') and (alpha == 'MASK' or 'leaf' in name.lower() or 'foliage' in name.lower())
    see = alpha == 'BLEND'
    BM = unreal.BlendMode
    m = Mat(name, two_sided=d['two_sided'] or leaf, blend_mode=BM.BLEND_TRANSLUCENT if see else BM.BLEND_MASKED if alpha == 'MASK' else BM.BLEND_OPAQUE,
            shading_model=unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE if leaf else unreal.MaterialShadingModel.MSM_DEFAULT_LIT, used_with_skeletal_mesh=True)
    if see:
        put(m.m, used_with_nanite=False, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    base, vc = m.vcol()
    base = m.mul(base, m.vector('Tint', d['color']))
    if d.get('t_base') in T:
        t = m.tex(T[d['t_base']])
        base = m.mul(base, t)
        if alpha == 'MASK':
            put(m.m, opacity_mask_clip_value=float(d['cutoff']))
            m.out(m.mul(t, m.c1(1.0), 'A'), 'OPACITY_MASK')
    elif alpha == 'MASK':
        m.out(vc, 'OPACITY_MASK', 'A')
    m.out(base, 'BASE_COLOR')
    if leaf:
        m.out(m.mul(base, m.c3((.8, .95, .35))), 'SUBSURFACE_COLOR')
    rough, metal = m.scalar('Roughness', d['rough']), m.scalar('Metallic', d['metal'])
    if d.get('t_orm') in T:
        o = m.tex(T[d['t_orm']], 'MASKS')
        rough, metal = m.mul(rough, o, bo='G'), m.mul(metal, o, bo='B')
    m.out(rough, 'ROUGHNESS')
    m.out(metal, 'METALLIC')
    if d.get('t_normal') in T:
        m.out(m.tex(T[d['t_normal']], 'NORMAL'), 'NORMAL')
    e = d['emissive']
    if max(e) > 0:
        k = float(d['emissive_strength'])
        c = m.vector('Emissive', [e[0] * k, e[1] * k, e[2] * k, 1])
        m.out(m.mul(c, m.tex(T[d['t_emissive']])) if d.get('t_emissive') in T else c, 'EMISSIVE_COLOR')
    if see:
        m.out(m.scalar('Opacity', max(.12, d['color'][3] if len(d['color']) > 3 else .4)), 'OPACITY')
    m.finish()


# ───────────────────────── モデル ─────────────────────────
class Model:
    def __init__(self, mid, group):
        self.id, self.group = mid, group
        self.boxes, self.points, self.parts = [], [], []
        self.mesh_collision, self.placeholder, self.size = False, False, 1.0


def glb_sources(P):
    """読み込むGLBの一覧。assets/world/ue が本命、ue5/Import/models は予備"""
    out = {}
    for d in (os.path.join(P.imp, 'models'), os.path.join(P.assets, 'world', 'ue')):
        if os.path.isdir(d):
            for f in sorted(os.listdir(d)):
                if f.lower().endswith('.glb'):
                    out[os.path.splitext(f)[0]] = os.path.join(d, f)
    return out


def stage_models(P, world):
    """GLBを1モデルずつに分けて Saved/BasouBuild/stage に書く。→ (モデル, 書いたファイル, 素材)"""
    models, files, mats = {}, [], {}

    def emit(name, shape, kind, collision=None, gmats=None):
        """kind: nanite か plain。素材名は「群の名前_元の名前」に付け替える"""
        if not shape.tris():
            return False
        slots = glb.write_glb(P.st(name + '.glb'), shape, name)
        files.append({'name': name, 'kind': kind, 'collision': collision, 'slots': [[s, s if s in ORIGINAL else 'M_%s_%s' % (gmats, s[2:] if s.startswith('M_') else s)] for s in slots]})
        return True

    for group, path in sorted(glb_sources(P).items(), key=lambda q: (q[0] == 'animals', q[0])):
        try:
            g = glb.Glb(path)
            info = glb.materials_of(g)
            used = {}
            for n, d in info.items():
                if d['alpha'] == 'BLEND' and ('leaf' in n.lower() or 'bill' in n.lower()):
                    d['alpha'], d['cutoff'] = 'MASK', .4      # 葉は「半透明」ではなく「切り抜き」にする（影と Nanite のため）
                for key, suf in (('base', 'col'), ('orm', 'orm'), ('normal', 'nrmgl'), ('emissive_tex', 'emi')):
                    if d[key] is None:
                        continue
                    b, mime, _ = g.image_bytes(d[key])
                    ext = {'image/png': '.png', 'image/jpeg': '.jpg'}.get(mime)
                    if not ext:
                        R.warn('%s の画像は UE が読めない形式（%s）なので使いません' % (group, mime))
                        continue
                    tn = used.setdefault((d[key], suf), 'T_glb_%s_%d_%s' % (group, d[key], suf))
                    fp = P.st(tn + ext)
                    with open(fp, 'wb') as f:
                        f.write(b)
                    d['t_' + {'base': 'base', 'orm': 'orm', 'normal': 'normal', 'emissive_tex': 'emissive'}[key]] = tn
                mats['M_%s_%s' % (group, n[2:] if n.startswith('M_') else n)] = d
            for r in g.roots():
                mid = g.nodes[r].get('name', '')
                mid = mid[:-4] if mid.endswith('_rig') else mid
                if not mid or glb.SKIP.search(mid) or mid in models:      # 同じ名前は先に読んだほう（乗れる馬は vehicles のもの）を使う
                    continue
                s = glb.split_model(g, r)
                m = Model(mid, group)
                m.boxes, m.points, m.mesh_collision = s['boxes'], s['points'], s['mesh_collision']
                lo, hi = s['body'].bounds()
                m.size = max(.1, max(hi[a] - lo[a] for a in range(3))) if s['body'].tris() else 1.0
                movable = group in ('vehicles', 'animals')
                # ガラスなど透ける面は Nanite に入れられないので別の形にする（動く物は Nanite を使わないのでそのまま）
                if not movable:
                    see = glb.Shape()
                    for k in [k for k in s['body'].prims if info.get(k, {}).get('alpha') == 'BLEND']:
                        see.prims[k] = s['body'].prims.pop(k)
                    if see.tris():
                        s['parts'].append({'name': 'GLASS', 'pos': [0, 0, 0], 'shape': see, 'extras': {}})
                kind = 'plain' if movable or m.mesh_collision or s['body'].tris() < 200 else 'nanite'
                col = 'mesh' if m.mesh_collision else m.boxes or None
                if not emit('SM_' + mid, s['body'], kind, col, group):
                    if not s['parts']:
                        R.warn('モデル %s は中身が空です' % mid)
                        continue
                    box = glb.Shape()      # 本体が無く部品だけのモデル。目に見えない小さな箱を本体にする
                    box.box('M_Dark', 0, .01, 0, .005, .005, .005)
                    emit('SM_' + mid, box, 'plain', col, group)
                for q in s['parts']:
                    an = glb_name('%s__%s' % (mid, q['name']))
                    door = q['name'].startswith('DOOR_')
                    lo, hi = q['shape'].bounds() if q['shape'].tris() else ([0] * 3, [0] * 3)
                    # 壊れる部品・扉・車輪の当たりは、外形の箱で十分
                    bx = [[(lo[a] + hi[a]) / 2 for a in range(3)] + [max(.02, (hi[a] - lo[a]) / 2) for a in range(3)] + [0.0]] if door or q['name'].startswith('BRK_') else None
                    if emit('SM_' + an, q['shape'], 'plain', bx, group):
                        m.parts.append({'name': q['name'], 'asset': an, 'pos': q['pos'], 'extras': q['extras']})
                models[mid] = m
            R.info('モデルのまとまり「%s」を分けました（%s）' % (group, os.path.basename(path)))
        except Exception as e:
            R.fail('モデルのまとまり「%s」を読めませんでした' % group, e)
    # 届いていないモデルは、大きさの合った仮の形で埋める
    missing = [k for k in list(world.get('instances', {})) + ['rice_patch', 'grass_patch', 'cabbage', 'daikon_plant', 'negi'] if k not in models]
    for k in missing:
        m = Model(k, 'own')
        size = (world.get('sizes') or {}).get(k)
        if k == 'rice_patch':
            shape = geo.blades('M_Rice', 2.0, 7, 5, .62, .011, (.035, .085, .014), (.17, .27, .05), 1)
        elif k == 'grass_patch':
            shape = geo.blades('M_Grass', 3.2, 9, 4, .34, .012, (.030, .055, .012), (.13, .17, .045), 2, .3)
        else:
            shape = geo.placeholder(k, size)
            m.placeholder = True
            w, h, d = size or [1, 1, 1]
            tr = k in geo.TREES
            m.boxes = [[0, h / 2, 0, max(.1, w * .04) if tr else w / 2, h / 2, max(.1, w * .04) if tr else d / 2, 0.0]]
            m.size = max(w, h, d)
        emit('SM_' + k, shape, 'nanite' if shape.tris() >= 200 else 'plain', None if k in NO_COLLIDE else m.boxes, 'own')
        models[k] = m
    ph = sorted(k for k in missing if models[k].placeholder)
    if ph:
        R.warn('まだ届いていないモデル %d 種類は、大きさだけ合わせた仮の形です: %s' % (len(ph), ' '.join(ph)))
    meta = {'models': {k: {'parts': [{'name': q['name'], 'asset': q['asset'], 'pos': q['pos']} for q in m.parts], 'points': m.points, 'boxes': m.boxes, 'group': m.group} for k, m in sorted(models.items())}}
    with open(os.path.join(P.data, 'ue_models.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
    return models, files, mats


def glb_name(s):
    """UEのアセット名に使えない文字を _ にする"""
    return ''.join(c if c.isalnum() and ord(c) < 128 or c == '_' else '_' for c in s)


def stage_land(P, V):
    """地形・道・水などの形を書き出す。→ (ファイル, 置く場所)"""
    files, place = [], []

    def emit(name, shape, collision, at=(0, 0, 0), kind='plain', cast=True):
        if shape.tris():
            slots = glb.write_glb(P.st(name + '.glb'), shape, name)
            files.append({'name': name, 'kind': kind, 'collision': collision, 'slots': [[s, s] for s in slots]})
            place.append((name, at, collision is not None, cast))
    cells = 64
    nt = (V.n - 1) // cells
    for tz in range(nt):
        for tx in range(nt):
            s, x, z = V.terrain_tile(tx, tz, cells)
            emit('SM_Terrain_%d_%d' % (tx, tz), s, 'mesh', (x, 0, z))
    emit('SM_Outer', V.outer(), None, kind='nanite', cast=False)
    for rid, s in V.roads():
        emit('SM_Road_' + glb_name(rid), s, None, cast=False)
    emit('SM_River', V.river(), None, cast=False)
    emit('SM_Fields', V.fields(), None, kind='nanite')
    emit('SM_Structures', V.structures(), 'mesh')
    emit('SM_Decor', V.decor(), None)
    n, (a, b) = V.splat()
    geo.write_png(P.st('T_splat0.png'), n, n, a)
    geo.write_png(P.st('T_splat1.png'), n, n, b)
    n, im = V.minimap()
    geo.write_png(P.st('T_minimap.png'), n, n, im)
    n, im = water_normal()
    geo.write_png(P.st('T_water_n.png'), n, n, im)
    R.info('地形 %d 枚・道 %d 本・川・田畑・橋・線路の形を計算しました' % (nt * nt, len(V.w.get('roads', []))))
    return files, place


def water_normal(n=256):
    """つなぎ目なしの、さざ波の凹凸"""
    import random
    r = random.Random(4)
    waves = []
    for _ in range(14):
        fx, fy = r.randint(-9, 9), r.randint(-9, 9)
        if fx or fy:
            waves.append((fx, fy, r.random() * 6.283, .55 / math.hypot(fx, fy) ** .7))
    im = bytearray(n * n * 3)
    for j in range(n):
        for i in range(n):
            u = v = 0.0
            for fx, fy, p, a in waves:
                c = math.cos((fx * i + fy * j) * 6.283185 / n + p) * a
                u += c * fx
                v += c * fy
            x, y, z = glb.norm3((-u * .09, -v * .09, 1.0))
            k = (j * n + i) * 3
            im[k], im[k + 1], im[k + 2] = int((x * .5 + .5) * 255), int((y * .5 + .5) * 255), int((z * .5 + .5) * 255)
    return n, im


def check_axis(P):
    """1m×2m×3m の箱を取り込んで、UEの読み込みが「X=東 Y=南 Z=上・1m=100cm」になっているか確かめる"""
    glb.write_glb(P.st('SM_Probe.glb'), geo.probe(), 'SM_Probe')
    a = run_tasks([(P.st('SM_Probe.glb'), 'SM_Probe')], MODELS, static_pipeline(False)).get('SM_Probe')
    if a is None:
        raise RuntimeError('試しの箱を取り込めませんでした。Interchange の設定が変わった可能性があります')
    ext = unreal.BasouBuildLibrary.get_mesh_extent(a)
    v = ext[0] if isinstance(ext, tuple) else ext
    got = [round(v.x * 2), round(v.y * 2), round(v.z * 2)]
    if [abs(g - e) <= 2 for g, e in zip(got, (100, 300, 200))] != [True] * 3:
        raise RuntimeError('モデルの向きか単位が想定と違います（期待 100,300,200 / 実際 %s）。basou_geo.py の ue_pos と読み込み設定を見直してください' % got)
    R.info('モデルの向きと単位は想定どおりです')


def import_meshes(P, S, files):
    """形の取り込み → 素材の割り当て → 当たり判定 → 保存"""
    n_new = n_ok = 0
    B = unreal.BasouBuildLibrary
    # 設定の並びだけが変わった場合も拾えるよう、当たり判定と素材名も指紋に入れる
    todo = []
    for f in files:
        h = S.digest(P.st(f['name'] + '.glb'), json.dumps([f['collision'], f['slots'], f['kind']]))
        if S.same(MODELS + '/' + f['name'], h):
            n_ok += 1
        else:
            todo.append((f, h))
    total = len(todo)
    for kind in ('plain', 'nanite'):
        part = [t for t in todo if t[0]['kind'] == kind]
        for b in batches(part, 24):
            try:
                got = run_tasks([(P.st(f['name'] + '.glb'), f['name']) for f, _ in b], MODELS, static_pipeline(kind == 'nanite'))
            except Exception as e:
                R.fail('形の取り込みに失敗（%s ほか）' % b[0][0]['name'], e)
                continue
            for f, h in b:
                a = got.get(f['name'])
                if a is None:
                    R.fail('形を取り込めませんでした: ' + f['name'])
                    continue
                assign(a, f['slots'], f['name'])
                c = f['collision']
                try:
                    if c == 'mesh':
                        done = B.set_mesh_collision(a)
                    elif c:
                        done = B.set_box_collision(a, [unreal.Vector(*geo.ue_pos(q[0], q[1], q[2])) for q in c], [unreal.Vector(q[3] * 100, q[5] * 100, q[4] * 100) for q in c], [geo.ue_yaw_mesh(q[6]) for q in c])
                    else:
                        done = B.clear_collision(a)
                    if not done:
                        R.warn('当たり判定を付けられませんでした: ' + f['name'])
                except Exception as e:
                    R.fail('当たり判定の設定に失敗: ' + f['name'], e)
                lib().save_loaded_asset(a, False)
                S.set(MODELS + '/' + f['name'], h)
                n_new += 1
                n_ok += 1
            S.save()
            unreal.log('[婆走] 形の取り込み %d / %d' % (n_new, total))
    R.info('形 %d 個（今回新しく取り込んだのは %d 個）' % (n_ok, n_new))


def assign(mesh, slots, name):
    """slots = [[GLBの中の素材名, 使うマテリアル名], …]。名前で合わせ、だめなら並び順で合わせる"""
    by = {a: b for a, b in slots}
    names = [str(q.get_editor_property('material_slot_name')) for q in mesh.get_editor_property('static_materials')]
    for i, n in enumerate(names):
        want = by.get(n) or (slots[i][1] if i < len(slots) else None)
        m = load(MATS + '/' + want) if want else None
        if m is None:
            R.warn('素材が見つかりません: %s（モデル %s）' % (want or n, name))
            continue
        mesh.set_material(i, m)


# ───────────────────────── 音・人物 ─────────────────────────
def make_audio(P, S):
    A = AUDIO + '/ATT_Basou'
    att = load(A)
    if att is None:
        att = unreal.AssetToolsHelpers.get_asset_tools().create_asset('ATT_Basou', AUDIO, unreal.SoundAttenuation, unreal.SoundAttenuationFactory())
        q = att.get_editor_property('attenuation')
        put(q, falloff_distance=6500.0, attenuation_shape_extents=unreal.Vector(350.0, 0.0, 0.0))
        put(att, attenuation=q)
        lib().save_loaded_asset(att, False)
    d = P.st('wav')
    os.makedirs(d, exist_ok=True)
    new, h = [], {}
    for k, p in wav.write_all(d):
        n = 'S_' + k
        h[n] = S.digest(p)
        if not S.same(AUDIO + '/' + n, h[n]):
            new.append((p, n))
    got = run_tasks(new, AUDIO) if new else {}
    for p, n in new:
        a = got.get(n)
        if a is None:
            R.fail('音を取り込めませんでした: ' + n)
            continue
        put(a, looping=n[2:] in wav.LOOPS, attenuation_settings=att)
        lib().save_loaded_asset(a, False)
        S.set(AUDIO + '/' + n, h[n])
    R.info('効果音 %d 種類' % len(wav.SFX))


def stage_chars(P):
    """人物の絵を取り込み置き場に出し、服の色違いごとの素材の設定を返す。体格と動きの数値もゲーム用データへ写す"""
    d, mats = os.path.join(P.imp, 'chars'), {}
    meta = os.path.join(d, 'chars.json')
    if not os.path.exists(meta):
        R.warn('人物の設定（ue5/Import/chars/chars.json）がありません')
        return mats
    with open(meta, encoding='utf-8') as f:
        info = json.load(f)
    shutil.copyfile(meta, os.path.join(P.data, 'ue_chars.json'))
    for cid, c in info['chars'].items():
        names = {'normal': ('n', 'nrmgl'), 'orm': ('orm', 'orm')}
        names.update({'c%d' % i: ('c%d' % i, 'c%d_col' % i) for i in range(c['variants'])})
        got = {}
        for k, (f, suf) in names.items():
            q = os.path.join(d, 'tex', '%s_%s.png' % (cid, f))
            if os.path.exists(q):
                got[k] = 'T_glb_char_%s_%s' % (cid, suf)
                shutil.copyfile(q, P.st(got[k] + '.png'))
            else:
                R.warn('人物の絵がありません: ' + q)
        for i in range(c['variants']):
            mats['M_Char_%s_v%d' % (cid, i)] = {'human': True, 'alpha': 'MASK', 'cutoff': .5, 'two_sided': True, 'color': [1, 1, 1, 1], 'rough': 1.0, 'metal': 1.0, 'emissive': [0, 0, 0], 'emissive_strength': 1.0,
                                                't_base': got.get('c%d' % i), 't_orm': got.get('orm'), 't_normal': got.get('normal')}
    CLIPS[:] = list(info['anim']['clips'])
    return mats


def import_chars(P, S):
    """ue5/Import/chars/*.glb（または assets/chars/ue の .glb .fbx）。骨つきの人物と、動き"""
    src, seen = [], set()
    for d in (os.path.join(P.imp, 'chars'), os.path.join(P.assets, 'chars', 'ue')):
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            stem, ext = os.path.splitext(f.lower())
            if ext in ('.glb', '.fbx') and stem not in seen:
                seen.add(stem)
                src.append(os.path.join(d, f))
    if not src:
        R.warn('人物モデル（ue5/Import/chars）がありません。人は仮の円柱で表示されます')
        return
    src.sort(key=lambda p: ('anim' in os.path.basename(p).lower(), not os.path.basename(p).lower().startswith(('granny', 'ume')), p))
    skel, n, na = None, 0, 0
    for p in src:
        stem, ext = os.path.splitext(os.path.basename(p))
        anim_only = 'anim' in stem.lower()
        name = 'SK_' + stem[3:] if stem.startswith('SK_') else 'SK_' + stem
        h = S.digest(p, 'chars')
        mark = ANIMS + '/.' + stem if anim_only else CHARS + '/' + name
        if anim_only and S.d['files'].get(mark) == h and lib().does_directory_have_assets(ANIMS):
            continue
        if not anim_only and S.same(mark, h):
            skel = skel or load(mark).get_editor_property('skeleton')
            n += 1
            continue
        try:
            if ext.lower() == '.glb':
                glb.Glb(p)          # 圧縮されていて読めない物をここで見分ける
            tmp = CHARS + '/Src_' + glb_name(stem)
            st = P.st(name + ext.lower())
            shutil.copyfile(p, st)
            t = unreal.AssetImportTask()
            put(t, filename=st, destination_path=tmp, destination_name=name, automated=True, replace_existing=True, save=False)
            put(t, async_=False)
            o = unreal.InterchangePipelineStackOverride()
            o.add_pipeline(skeletal_pipeline(skel, name, anim_only))
            put(t, options=o)
            unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t])
            found = 0
            for q in lib().list_assets(tmp, True, False):
                q = str(q).split('.')[0]
                a = lib().load_asset(q)
                if isinstance(a, unreal.SkeletalMesh) and not anim_only:
                    move(q, CHARS + '/' + name)
                    a = load(CHARS + '/' + name)
                    skel = skel or a.get_editor_property('skeleton')
                    found += 1
                elif isinstance(a, unreal.AnimSequence):
                    move(q, ANIMS + '/A_' + clip_name(q.rsplit('/', 1)[1], name))
                    na += 1
                    found += 1
            if not found:
                raise RuntimeError('骨つきの形も動きも見つかりませんでした')
            n += 0 if anim_only else 1
            S.set(mark, h)
            lib().save_directory(CHARS, True, True)
            lib().save_directory(ANIMS, True, True)
        except Exception as e:
            R.fail('人物の取り込みに失敗: ' + os.path.basename(p), e)
    lost = [c for c in CLIPS if not lib().does_asset_exist(ANIMS + '/A_' + c)]
    R.info('人物 %d 人・動き %d 種類' % (n, len(CLIPS) - len(lost)))
    if lost:
        R.warn('取り込めていない動き %d 種類: %s（その場面では、立ったままの姿勢になります）' % (len(lost), ' '.join(lost)))


# 動きの名前の一覧。人物の設定（chars.json）を読んだときに入れ替わる
CLIPS = 'idle walk run'.split()


def clip_name(asset, prefix=''):
    """取り込みで付いた長い名前（例 SK_ume_Anim_run_mad）から、動きの名前（run_mad）を取り出す"""
    s = asset.lower()
    best = ''
    for c in CLIPS:
        if (s == c or s.endswith('_' + c) or s.startswith(c + '_') or ('_' + c + '_') in s) and len(c) > len(best):
            best = c
    return best or glb_name(asset[len(prefix):].strip('_') or asset)


def move(a, b):
    if a == b:
        return
    if lib().does_asset_exist(b):
        lib().delete_asset(b)
    if not lib().rename_asset(a, b):
        raise RuntimeError('名前を付け直せませんでした: %s → %s' % (a, b))


# ───────────────────────── マップ ─────────────────────────
class Level:
    def __init__(self):
        self.L = sub(unreal.LevelEditorSubsystem)
        self.A = sub(unreal.EditorActorSubsystem)
        self.count = 0

    def open(self):
        if lib().does_asset_exist(LEVEL):
            if not self.L.load_level(LEVEL):
                raise RuntimeError('マップを開けませんでした: ' + LEVEL)
            old = [a for a in self.A.get_all_level_actors() if a and TAG in [str(t) for t in a.get_editor_property('tags')]]
            if old:
                self.A.destroy_actors(old)
            R.info('前回自動で置いた %d 個を片づけました（自分で足した物は残しています）' % len(old))
        elif not self.L.new_level(LEVEL):
            raise RuntimeError('新しいマップを作れませんでした: ' + LEVEL)

    def spawn(self, cls, name, folder, loc=(0, 0, 0), yaw=0.0, pitch=0.0):
        a = self.A.spawn_actor_from_class(cls, unreal.Vector(*loc), unreal.Rotator(roll=0.0, pitch=pitch, yaw=yaw))
        if a is None:
            raise RuntimeError('置けませんでした: ' + name)
        a.set_editor_property('tags', [unreal.Name(TAG)])
        try:
            a.set_actor_label(name)
            a.set_folder_path(unreal.Name('Basou/' + folder))
        except Exception:
            pass
        self.count += 1
        return a

    def mesh(self, asset, name, folder, loc, collide=True, cast=True):
        m = load(MODELS + '/' + asset)
        if m is None:
            return None
        a = self.spawn(unreal.StaticMeshActor, name, folder, loc)
        c = a.get_editor_property('static_mesh_component')
        c.set_static_mesh(m)
        c.set_collision_profile_name('BlockAll' if collide else 'NoCollision')
        put(c, cast_shadow=cast)
        return a

    def save(self):
        if not self.L.save_current_level():
            raise RuntimeError('マップを保存できませんでした')


def xform(x, y, z, ry, s):
    return unreal.Transform(location=unreal.Vector(*geo.ue_pos(x, y, z)), rotation=unreal.Rotator(roll=0.0, pitch=0.0, yaw=geo.ue_yaw_mesh(ry)), scale=unreal.Vector(s, s, s))


def offset(i, pos):
    """置いた個体 i=[x,y,z,ry,s] の中の、部品の位置（m）"""
    c, s = math.cos(i[3]), math.sin(i[3])
    k = i[4] if len(i) > 4 and isinstance(i[4], (int, float)) else 1.0
    return (i[0] + (pos[0] * c + pos[2] * s) * k, i[1] + pos[1] * k, i[2] + (-pos[0] * s + pos[2] * c) * k)


def scale_of(i):
    return float(i[4]) if len(i) > 4 and isinstance(i[4], (int, float)) and i[4] else 1.0


def place_models(LV, models, world, V):
    inst = dict(world.get('instances', {}))
    for k, v in V.crop_instances().items():
        inst[k] = inst.get(k, []) + v
    n = doors = lamps = 0
    for mid, arr in sorted(inst.items()):
        mesh = load(MODELS + '/SM_' + mid)
        md = models.get(mid)
        if mesh is None or md is None:
            R.warn('置けないモデル: ' + mid)
            continue
        try:
            building = md.group == 'buildings' or mid in ('crossing',)
            cull = 0.0 if building or mid in geo.TREES or mid == 'denchu' else min(42000.0, max(6000.0, md.size * 4600.0))
            if mid == 'rice_patch':
                cull = 22000.0
            g = LV.spawn(unreal.BasouInstanceGroup, mid, 'モデル')
            g.setup(mesh, [xform(i[0], i[1], i[2], i[3], scale_of(i)) for i in arr], unreal.Name(mid), mid not in NO_COLLIDE, cull)
            if mid in BREAK:
                g.set_breakable(unreal.Name(BREAK[mid][0]), float(BREAK[mid][1]))
            n += len(arr)
            for q in md.parts:
                pm = load(MODELS + '/SM_' + q['asset'])
                if pm is None:
                    continue
                at = [offset(i, q['pos']) for i in arr]
                if q['name'].startswith('DOOR_'):
                    ex = q['extras'] or {}
                    sl = ex.get('slide') or [0, 0, 0]
                    for i, p in zip(arr, at):
                        d = LV.spawn(unreal.BasouDoor, '%s_%s' % (mid, q['name']), '扉', geo.ue_pos(*p), geo.ue_yaw_mesh(i[3]))
                        d.setup(pm, unreal.Vector(*geo.ue_pos(*sl)), float(-ex.get('hinge', 0) if ex.get('hinge') else 0 if ex.get('slide') else -95))
                        doors += 1
                    continue
                g = LV.spawn(unreal.BasouInstanceGroup, '%s_%s' % (mid, q['name']), '部品')
                brk = q['name'].startswith('BRK_')
                kind = (q['extras'] or {}).get('brk') or (q['name'].split('_') + ['wood'])[1] if brk else ''
                g.setup(pm, [xform(p[0], p[1], p[2], i[3], scale_of(i)) for i, p in zip(arr, at)], unreal.Name(mid), brk, 0.0 if not brk else 16000.0)
                if brk:
                    g.set_breakable(unreal.Name(kind if kind in ('glass', 'wood', 'shoji', 'tile', 'pot') else 'wood'), 6.0)
            if building or mid in ('denchu', 'lantern'):
                street = mid == 'denchu'
                for q in md.points:
                    if not q['name'].startswith('LIGHT_') or lamps > 420:
                        continue
                    for i in arr:
                        a = LV.spawn(unreal.PointLight, '灯り_%s_%s' % (mid, q['name'][6:]), '灯り', geo.ue_pos(*offset(i, q['pos'])))
                        c = a.get_editor_property('point_light_component')
                        c.set_mobility(unreal.ComponentMobility.MOVABLE)
                        put(c, intensity_units=unreal.LightUnits.LUMENS, intensity=1400.0 if street else 170.0, attenuation_radius=1500.0 if street else 700.0, cast_shadows=False, max_draw_distance=16000.0 if street else 6000.0, max_distance_fade_range=1200.0, light_color=unreal.Color(r=255, g=206, b=150, a=255))
                        lamps += 1
        except Exception as e:
            R.fail('モデルを置けませんでした: ' + mid, e)
    # 草は128m四方ごとに分ける
    gm = load(MODELS + '/SM_grass_patch')
    if gm:
        for (a, b), arr in sorted(V.grass_instances().items()):
            g = LV.spawn(unreal.BasouInstanceGroup, '草_%d_%d' % (a, b), '草')
            g.setup(gm, [xform(*i) for i in arr], unreal.Name('grass_patch'), False, 9000.0)
            n += len(arr)
    R.info('モデル %d 個・扉 %d 枚・灯り %d 個を置きました' % (n, doors, lamps))


def place_sky(LV):
    LV.spawn(unreal.SkyAtmosphere, '大気', '空')
    a = LV.spawn(unreal.DirectionalLight, '太陽', '空', (0, 0, 30000), yaw=-120.0, pitch=-46.0)
    c = a.get_component_by_class(unreal.DirectionalLightComponent)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    put(c, intensity=9.0, atmosphere_sun_light=True, cast_cloud_shadows=True, light_source_angle=.6, enable_light_shaft_bloom=True)
    a = LV.spawn(unreal.SkyLight, '空の光', '空', (0, 0, 20000))
    c = a.get_component_by_class(unreal.SkyLightComponent)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    put(c, real_time_capture=True, lower_hemisphere_is_black=False)
    a = LV.spawn(unreal.ExponentialHeightFog, '霞', '空', (0, 0, 0))
    c = a.get_component_by_class(unreal.ExponentialHeightFogComponent)
    put(c, fog_density=.006, fog_height_falloff=.12, enable_volumetric_fog=True, volumetric_fog_distance=9000.0, fog_max_opacity=.92)
    LV.spawn(unreal.VolumetricCloud, '雲', '空')
    a = LV.spawn(unreal.PostProcessVolume, '画づくり', '空')
    s = a.get_editor_property('settings')
    for k, v in dict(auto_exposure_min_brightness=-1.0, auto_exposure_max_brightness=12.0, auto_exposure_bias=.35, bloom_intensity=.5, vignette_intensity=.28, motion_blur_amount=.18, film_grain_intensity=.06,
                     color_saturation=unreal.Vector4(1.04, 1.04, 1.0, 1.0)).items():
        put(s, **{'override_' + k: True, k: v})
    put(a, unbound=True, settings=s)
    R.info('空・太陽・雲・霞・画づくりを置きました')


def build_level(P, V, models, place):
    LV = Level()
    LV.open()
    for name, at, collide, cast in place:
        LV.mesh(name, name[3:], '地形', geo.ue_pos(*at), collide, cast)
    place_models(LV, models, V.w, V)
    place_sky(LV)
    # 村の端の見えない壁
    cube = unreal.EditorAssetLibrary.load_asset('/Engine/BasicShapes/Cube')
    for k, (x, y, sx, sy) in enumerate(((51150, 0, 1, 1024), (-51150, 0, 1, 1024), (0, 51150, 1024, 1), (0, -51150, 1024, 1))):
        a = LV.spawn(unreal.StaticMeshActor, '見えない壁_%d' % k, '地形', (x, y, 10000))
        c = a.get_editor_property('static_mesh_component')
        c.set_static_mesh(cube)
        a.set_actor_scale3d(unreal.Vector(sx, sy, 320))
        c.set_visibility(False)
        put(a, hidden=True)
    with open(os.path.join(P.data, 'pois.json'), encoding='utf-8') as f:
        spawn = json.load(f).get('spawn') or {'x': -47, 'z': 42, 'heading': 1.57}
    y = V.at(spawn.get('x', 0), spawn.get('z', 0))
    LV.spawn(unreal.PlayerStart, '開始位置', '', geo.ue_pos(spawn.get('x', 0), y + 1.2, spawn.get('z', 0)), geo.ue_yaw_facing(spawn.get('heading', 0)))
    LV.save()
    R.info('マップ %s に %d 個を置いて保存しました' % (LEVEL, LV.count))


# ───────────────────────── 全体の流れ ─────────────────────────
def copy_data(P):
    src = os.path.join(P.repo, 'data')
    n = 0
    if os.path.isdir(src):
        for f in os.listdir(src):
            if f.lower().endswith(('.json', '.bin')):
                shutil.copyfile(os.path.join(src, f), os.path.join(P.data, f))
                n += 1
    for need in ('world.json', 'heightmap.bin', 'surface.bin', 'pois.json', 'missions.json', 'npcs.json', 'vehicles.json', 'weapons.json'):
        if not os.path.exists(os.path.join(P.data, need)):
            raise RuntimeError('必要なデータがありません: Content/Data/%s（basou/data が ue5 の隣にあるか確かめてください）' % need)
    if n:
        R.info('データ %d 個を写しました' % n)


def step(name, fn, *a):
    unreal.log('[婆走] ── %s ──' % name)
    try:
        return fn(*a)
    except Exception as e:
        R.fail(name + ' に失敗', e)
        return None


def main():
    global R
    R = Report()
    P = Paths()
    rep = os.path.join(P.out, '村づくり報告.txt')
    plain = os.path.join(P.out, 'report.txt')          # バッチファイルが読む用（英数字の名前）
    finished = False
    S = State(os.path.join(P.out, 'state.json'))
    try:
        if not hasattr(unreal, 'BasouBuildLibrary'):
            raise RuntimeError('ゲーム本体（C++）がまだ組み立てられていません。SETUP_WINDOWS.bat を最初から実行してください')
        copy_data(P)
        for f in os.listdir(P.stage):
            q = P.st(f)
            if os.path.isfile(q):
                os.remove(q)
        with open(os.path.join(P.data, 'world.json'), encoding='utf-8') as f:
            world = json.load(f)
        rd = lambda n: open(os.path.join(P.data, n), 'rb').read()
        V = geo.Village(world, rd('heightmap.bin'), rd('surface.bin'))
        for d in (MODELS, MATS, TEX, UI, AUDIO, CHARS, ANIMS, MAPS):
            lib().make_directory(d)
        check_axis(P)
        models, files, mats = stage_models(P, world)
        V.wire_points = [q['pos'] for q in models['denchu'].points if q['name'].startswith('WIRE_')] if 'denchu' in models else []
        mats.update(step('人物の準備', stage_chars, P) or {})
        land, place = stage_land(P, V)
        T = step('画像の取り込み', make_textures, P, S) or {}
        S.save()
        step('専用の素材づくり', make_own_materials, T)
        ok = 0
        for n, d in sorted(mats.items()):
            if step('素材 ' + n, lambda: make_glb_material(n, d, T) or True):
                ok += 1
        R.info('モデルの素材 %d 種類' % ok)
        step('形の取り込み', import_meshes, P, S, land + files)
        S.save()
        step('効果音づくり', make_audio, P, S)
        S.save()
        step('人物の取り込み', import_chars, P, S)
        S.save()
        step('村の配置', build_level, P, V, models, place)
        finished = True
    except Exception as e:
        R.fail('村づくりを続けられません', e)
    S.save()
    for p in (rep, plain):
        R.write(p, finished)
    unreal.log('[婆走] 村づくり%s。報告: %s' % ('完了' if finished and not R.bad else 'に失敗がありました', rep))
    return finished and not R.bad


if __name__ == '__main__':
    main()
