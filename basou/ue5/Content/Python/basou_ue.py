# -*- coding: utf-8 -*-
"""村づくりの共通の道具: 置き場所の名前・報告・前回の記録・取り込み・素材(マテリアル)の組み立て。

basou_build.py（全体の流れ）と basou_mats.py（素材）が使う。報告 R はどの台本からも同じ1つを使う。
"""
import hashlib
import json
import os
import time
import traceback

import unreal

ROOT = '/Game/Basou'
MODELS, MATS, TEX, UI, AUDIO, CHARS, ANIMS, MAPS = [ROOT + '/' + n for n in ('Models', 'Materials', 'Textures', 'UI', 'Audio', 'Chars', 'Anims', 'Maps')]
LEVEL = MAPS + '/L_Basou'
TAG = 'BasouAuto'
VERSION = 5            # 作り方を変えたら増やす（前回の結果を使い回さない）


# ───────────────────────── 記録 ─────────────────────────
class Report:
    def __init__(self):
        self.reset()

    def reset(self):
        """村づくりを始めるたびに空にする（どの台本も同じ1つを見ているので、作り直さずに中身だけ捨てる）"""
        self.t0 = time.time()
        self.ok, self.bad, self.note = [], [], []
        self.lost = []             # 入れられなかった設定。素材・絵・形は、これが増えていたら「できた」と数えない
        self.no_renderer = False   # 素材を組み立てられない起動のしかただった（画面なしで描画の係がいない）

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
        a = ['婆走 -BASOU- 村づくり報告', '状態: ' + ('完了' if finished and not self.bad else 'できていない物があります。下の「失敗」を直してから遊んでください' if finished else '途中で止まりました'),
             'かかった時間: %d 秒' % (time.time() - self.t0), '', '■ できたこと'] + ['  ・' + s for s in self.ok]
        a += ['', '■ 失敗（%d件）' % len(self.bad)] + (['  ×' + s for s in self.bad] or ['  なし'])
        a += ['', '■ 気づいたこと（見た目などを確かめてほしい所）'] + (['  ・' + s for s in self.note] or ['  なし'])
        if self.bad:
            a += ['', '失敗した物は「できた」と記録していません。もう一度 SETUP_WINDOWS.bat を動かすと、その物だけ作り直します。']
            a += ['同じ失敗が続くときは、PROMPTS_JA.md の「村づくりの失敗を直してもらう」を Claude Code に貼り、このファイルも見せてください。']
        if self.no_renderer:
            a += ['', 'RETRY=EDITOR']      # tools/basou.ps1 への合図: エディターを開いてやり直す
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
            R.lost.append('%s.%s' % (type(obj).__name__, k))
            R.warn('設定「%s」を入れられません（%s）: %s' % (k, type(obj).__name__, str(e).split('\n')[0][:120]))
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
        for k in ('files', 'born', 'uses'):
            self.d.setdefault(k, {})

    @staticmethod
    def digest(path, extra=''):
        h = hashlib.sha1(extra.encode('utf-8'))
        with open(path, 'rb') as f:
            h.update(f.read())
        return h.hexdigest()

    def same(self, asset, h):
        return self.d['files'].get(asset) == h and lib().does_asset_exist(asset)

    def set(self, asset, h):
        """全部うまくいった物だけを記録する。記録の無い物は、次に動かしたとき作り直す"""
        self.d['files'][asset] = h

    def drop(self, asset):
        self.d['files'].pop(asset, None)

    def newborn(self, asset):
        """アセットを一から作ったときに呼ぶ。消えて作り直された物を使っている素材は、つながりが切れているので作り直す"""
        self.d['born'][asset] = self.d['born'].get(asset, 0) + 1

    def stamp(self, asset):
        return '%s/%d' % (self.d['files'].get(asset, ''), self.d['born'].get(asset, 0))

    def save(self):
        with open(self.path, 'w', encoding='utf-8') as f:
            json.dump(self.d, f)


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
        self.path, self.name, self.errors, self.lost = MATS + '/' + name, name, [], len(R.lost)
        self.L = unreal.MaterialEditingLibrary
        m = load(self.path)
        if m is None:
            m = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, MATS, unreal.Material, unreal.MaterialFactoryNew())
        else:
            self.L.delete_all_material_expressions(m)
        self.m, self.k, self.pack = m, 0, None
        put(m, two_sided=False, blend_mode=unreal.BlendMode.BLEND_OPAQUE, shading_model=unreal.MaterialShadingModel.MSM_DEFAULT_LIT, tangent_space_normal=True, use_material_attributes=False)
        put(m, used_with_nanite=True, used_with_instanced_static_meshes=True)
        put(m, **props)

    def n(self, cls, **props):
        self.k += 1
        e = self.L.create_material_expression(self.m, getattr(unreal, 'MaterialExpression' + cls), -300 * (1 + self.k // 6), 160 * (self.k % 6))
        return put(e, **props)

    def link(self, a, b, pin='', out=''):
        """a の出力 out を、b の入力 pin へ。名前は大文字小文字と空白の違いだけを許す（似た名前へ間違ってつながない）。空の名前は1番目"""
        names = [pin]
        if pin:
            try:
                real = [str(x) for x in self.L.get_material_expression_input_names(b)]
                key = lambda s: s.replace(' ', '').lower()
                names = [r for r in real if key(r) == key(pin)] + names
            except Exception:
                pass
        for q in names:
            if self.L.connect_material_expressions(a, out, b, q):
                return b
        self.errors.append('%s に入力「%s」が無い' % (type(b).__name__, pin))
        return b

    # 出力の名前 → まとめ役(MakeMaterialAttributes)の入力の名前
    PACK = {'BASE_COLOR': 'BaseColor', 'METALLIC': 'Metallic', 'SPECULAR': 'Specular', 'ROUGHNESS': 'Roughness', 'EMISSIVE_COLOR': 'EmissiveColor', 'OPACITY': 'Opacity', 'OPACITY_MASK': 'OpacityMask', 'NORMAL': 'Normal',
            'WORLD_POSITION_OFFSET': 'WorldPositionOffset', 'SUBSURFACE_COLOR': 'SubsurfaceColor', 'AMBIENT_OCCLUSION': 'AmbientOcclusion', 'CLEAR_COAT': 'ClearCoat', 'CLEAR_COAT_ROUGHNESS': 'ClearCoatRoughness'}

    def packed(self):
        """上塗り(クリアコート)のように、個別の出力口が Python に無い物を使うとき。出力を1つにまとめてから渡す"""
        self.pack = self.n('MakeMaterialAttributes')
        put(self.m, use_material_attributes=True)

    def out(self, a, prop, out=''):
        if self.pack is not None:
            self.link(a, self.pack, self.PACK[prop], out)
            return
        try:
            if self.L.connect_material_property(a, out, getattr(unreal.MaterialProperty, 'MP_' + prop)):
                return
        except Exception:
            pass            # その種類の素材に無い出力だと、False ではなく例外になる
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

    def pic(self, name, t, kind='LINEAR_COLOR', clamp=False):
        """Custom ノードへ渡す絵。読み取り方の枠(16個まで)を食わないよう、共用の物を使う"""
        e = self.n('TextureObjectParameter', parameter_name=name, texture=t, sampler_type=getattr(unreal.MaterialSamplerType, 'SAMPLERTYPE_' + kind))
        SS = unreal.SamplerSourceMode
        return put(e, sampler_source=SS.SSM_CLAMP_WORLD_GROUP_SETTINGS if clamp else SS.SSM_WRAP_WORLD_GROUP_SETTINGS)

    def code(self, desc, text, ins, size=3, outs=()):
        """画素の計算(HLSL)を書いた箱。ins = [(名前, 部品 または (部品, 出力名))]、outs = [(名前, 数の個数)]。1番目の出力が return の値"""
        T = unreal.CustomMaterialOutputType
        kind = [None, T.CMOT_FLOAT1, T.CMOT_FLOAT2, T.CMOT_FLOAT3, T.CMOT_FLOAT4]
        a, b = [], []
        for n, _ in ins:
            a.append(put(unreal.CustomInput(), input_name=unreal.Name(n)))
        for n, k in outs:
            b.append(put(unreal.CustomOutput(), output_name=unreal.Name(n), output_type=kind[k]))
        e = self.n('Custom', description=desc, code=text.strip(), output_type=kind[size], inputs=a, additional_outputs=b)
        for n, q in ins:
            q, o = q if isinstance(q, tuple) else (q, '')
            if not self.L.connect_material_expressions(q, o, e, n):
                self.errors.append('%s の入力 %s' % (desc, n))
        return e

    def param(self, mpc, name):
        """毎コマ C++ が書き込む共通の数値"""
        return self.n('CollectionParameter', collection=mpc, parameter_name=unreal.Name(name))

    def finish(self):
        """組み立てを確かめて保存する。→ 全部うまくいったか。
        画面なしで描画の係がいない起動だと、recompile_material は部品のつなぎだけを素材へ届けてから例外になる（5.9 の説明書）。
        そのときも保存はし、「できた」とは数えず、エディターでのやり直しへ回す"""
        if self.pack is not None and not self.L.connect_material_property(self.pack, '', unreal.MaterialProperty.MP_MATERIAL_ATTRIBUTES):
            self.errors.append('出力 まとめ役')
        try:
            self.errors += [str(x)[:160] for x in (self.L.recompile_material(self.m) or [])]
        except Exception as e:
            R.no_renderer = True
            self.errors.append('組み立てて確かめることができない: ' + str(e).split('\n')[0][:120])
        self.errors += ['設定 ' + s for s in R.lost[self.lost:]]
        if not lib().save_loaded_asset(self.m, False):
            self.errors.append('保存できない')
        if self.errors:
            R.fail('素材 %s ができていません: %s' % (self.name, ' / '.join(self.errors[:4])))
        return not self.errors


def mask(m, a, ch, src=''):
    e = m.n('ComponentMask', r='r' in ch, g='g' in ch, b='b' in ch, a='a' in ch)
    return m.link(a, e, '', src)
