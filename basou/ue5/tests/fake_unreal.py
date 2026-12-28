# -*- coding: utf-8 -*-
"""UEの外で basou_build.py を通しで動かすための、偽物の unreal モジュール。

py_api.json は公開されている Python API の頁（5.9版）から写した「実在するクラス・設定名・関数・引数の数」の一覧。
ここに無い名前を使うと、その場で失敗する。UEの中の動作そのものは確かめられない。
FAULT に印を入れると、実物で起こりうる失敗をまねる:
  no_renderer=描画の係がいない起動（素材の組み立てが例外になる） picture=この名前の絵を断る
  collision='false'（当たり判定の関数が False） 'raise'（例外） nanite=Nanite の設定が例外
"""
import copy
import json
import os
import struct
import sys
import types

API = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'py_api.json'), encoding='utf-8'))
ASSETS, ACTORS, LOGS, BAD = {}, [], [], []
PROJECT = None
FAULT = {}


def chain(c):
    while c in API:
        yield c, API[c]
        c = API[c]['base']


def find(c, kind, name):
    for _, d in chain(c):
        if name in d[kind]:
            return d[kind][name] if isinstance(d[kind], dict) else True
    return None


class Meta(type):
    def __getattr__(cls, k):
        if k.startswith('__'):
            raise AttributeError(k)
        if find(cls.__name__, 'enums', k):
            return '%s.%s' % (cls.__name__, k)
        if find(cls.__name__, 'methods', k):
            return Method(cls, cls.__name__, k)
        raise AttributeError('unreal.%s に %s はありません' % (cls.__name__, k))


class Method:
    def __init__(self, obj, c, k):
        self.obj, self.c, self.k = obj, c, k

    def __call__(self, *a, **kw):
        need, most, _, names = find(self.c, 'methods', self.k)
        if not need <= len(a) + len(kw) <= most or any(x not in names for x in kw):
            raise TypeError('%s.%s の引数が合いません: %d 個（必要 %d〜%d）' % (self.c, self.k, len(a) + len(kw), need, most))
        f = IMPL.get(self.c + '.' + self.k) or IMPL.get(self.k)
        return f(self.obj, *a, **kw) if f else None


# 中身の部品（実物では自動で付いている物）
SUBS = {'mesh_pipeline': 'InterchangeGenericMeshPipeline', 'common_meshes_properties': 'InterchangeGenericCommonMeshesProperties', 'material_pipeline': 'InterchangeGenericMaterialPipeline',
        'texture_pipeline': 'InterchangeGenericTexturePipeline', 'animation_pipeline': 'InterchangeGenericAnimationPipeline',
        'common_skeletal_meshes_and_animations_properties': 'InterchangeGenericCommonSkeletalMeshesAndAnimationsProperties',
        'static_mesh_component': 'StaticMeshComponent', 'point_light_component': 'PointLightComponent', 'second_fog_data': 'ExponentialHeightFogData', 'settings': 'PostProcessSettings', 'attenuation': 'SoundAttenuationSettings'}


class Obj(metaclass=Meta):
    def __init__(self, *a, **kw):
        c = type(self).__name__
        self.p, self.inst = {}, []
        ct = API.get(c, {}).get('ctor', [])
        for k, v in list(zip(ct, a)) + list(kw.items()):
            if k not in ct:
                raise TypeError('unreal.%s(%s=…) という引数はありません' % (c, k))
            self.p[k] = v

    def set_editor_property(self, k, v):
        if not find(type(self).__name__, 'props', k):
            BAD.append('%s.%s' % (type(self).__name__, k))
            raise Exception('Failed to find property %s' % k)
        self.p[k] = v

    def get_editor_property(self, k):
        if not find(type(self).__name__, 'props', k):
            BAD.append('%s.%s' % (type(self).__name__, k))
            raise Exception('Failed to find property %s' % k)
        if k not in self.p and k in SUBS:
            self.p[k] = cls(SUBS[k])()
        return self.p.get(k)

    def __getattr__(self, k):
        if k.startswith('__') or k in ('p', 'inst'):
            raise AttributeError(k)
        if k in self.p:
            return self.p[k]
        if find(type(self).__name__, 'methods', k):
            return Method(self, type(self).__name__, k)
        raise AttributeError('%s に %s はありません' % (type(self).__name__, k))

    def __str__(self):
        return self.p.get('name', type(self).__name__)


CLS = {}


def cls(name):
    if name not in CLS:
        if name not in API:
            raise AttributeError('unreal に %s はありません' % name)
        b = API[name]['base']
        CLS[name] = Meta(name, (cls(b) if b in API else Obj,), {})
    return CLS[name]


def new_asset(path, c):
    a = cls(c)()
    a.path = path
    ASSETS[path] = a
    return a


def imp(tools, tasks):
    for t in tasks:
        f, folder, o = t.p['filename'], t.p['destination_path'], t.p.get('options')
        assert os.path.exists(f), f
        ext = os.path.splitext(f)[1]
        name = os.path.splitext(os.path.basename(f))[0]
        if ext == '.glb':
            assert o is not None
            d = open(f, 'rb').read()
            j = json.loads(d[20:20 + struct.unpack_from('<I', d, 12)[0]])
            if j.get('skins') or j.get('animations'):
                if j.get('skins'):
                    a = new_asset(folder + '/' + name, 'SkeletalMesh')
                    a.p['skeleton'] = new_asset(folder + '/' + name + '_Skeleton', 'Skeleton') if 'Skeleton' in API else 'skel'
                for q in j.get('animations', []):
                    new_asset(folder + '/' + name + '_Anim_' + q['name'], 'AnimSequence')
                continue
            a = new_asset(folder + '/' + name, 'StaticMesh')
            a.p['static_materials'] = [cls('StaticMaterial')(material_slot_name=m['name']) for m in j['materials']]
            lo, hi = [1e9] * 3, [-1e9] * 3
            for pr in j['meshes'][0]['primitives']:
                q = j['accessors'][pr['attributes']['POSITION']]
                lo = [min(a_, b) for a_, b in zip(lo, q['min'])]
                hi = [max(a_, b) for a_, b in zip(hi, q['max'])]
            a.bounds = [(hi[0] - lo[0]) * 100, (hi[2] - lo[2]) * 100, (hi[1] - lo[1]) * 100]
            a.origin = [(hi[0] + lo[0]) * 50, (hi[2] + lo[2]) * 50, (hi[1] + lo[1]) * 50]
            a.mats, a.col, a.tri = {}, None, sum(j['accessors'][pr['indices']]['count'] // 3 for pr in j['meshes'][0]['primitives'])
            a.nan = cls('MeshNaniteSettings')()
            if name == 'SM_Probe':
                q = j['accessors'][j['meshes'][0]['primitives'][0]['attributes']['TEXCOORD_0']]
                at = 28 + struct.unpack_from('<I', d, 12)[0] + j['bufferViews'][q['bufferView']].get('byteOffset', 0) + q.get('byteOffset', 0)
                a.uvs = [struct.unpack_from('<ff', d, at + k * 8) for k in range(q['count'])]
        elif ext == '.wav':
            new_asset(folder + '/' + name, 'SoundWave')
        else:
            # UE の初期設定は、2のべき乗でない絵を断り、凹凸や全天の絵らしい物を自動で直す
            q = o.pipes[0].p['material_pipeline'].p['texture_pipeline'].p if o is not None and o.pipes else {}
            size = struct.unpack('>II', open(f, 'rb').read(24)[16:]) if ext == '.png' else (1, 1)
            if name in FAULT.get('picture', ()) or not q.get('import_textures') or not q.get('allow_non_power_of_two') and any(v & (v - 1) for v in size):
                continue
            a = new_asset(folder + '/' + name, 'Texture2D')
            a.guessed = q.get('detect_normal_map_texture', True) or q.get('detect_long_lat_cubemap', True)
        t.p['imported_object_paths'] = [folder + '/' + name + '.' + name]


def rename(_, a, b):
    ASSETS[b] = ASSETS.pop(a)
    return True


def spawn(_, c, loc, rot=None, transient=False):
    a = c()
    a.loc, a.rot = loc, rot
    ACTORS.append(a)
    return a


def comp(self, c=None):
    if not hasattr(self, 'comps') or self.comps is None:
        self.comps = {}
    return self.comps.setdefault(c.__name__, c())


Obj.comps = None
Obj.pipes = ()
PINS = {'Multiply': 'A B', 'Add': 'A B', 'LinearInterpolate': 'A B Alpha', 'TextureSample': 'UVs MipValue', 'Panner': 'Coordinate Time Speed', 'Sine': 'Input', 'OneMinus': 'Input', 'ComponentMask': 'Input', 'Clamp': 'Input Min Max', 'Fresnel': 'ExponentIn', 'AppendVector': 'A B', 'TruncateLWC': 'Input',
        'MakeMaterialAttributes': 'BaseColor Metallic Specular Roughness Anisotropy EmissiveColor Opacity OpacityMask Normal Tangent WorldPositionOffset SubsurfaceColor ClearCoat ClearCoatRoughness AmbientOcclusion'}


def pins(_, e):
    k = type(e).__name__.replace('MaterialExpression', '')
    if k == 'Custom':
        return [str(i.p['input_name']) for i in e.p['inputs']]
    if k == 'SingleLayerWaterMaterialOutput':
        return ['Scattering Coefficients', 'Absorption Coefficients', 'PhaseG', 'Color Scale Behind Water']
    q = PINS[type(e).__name__.replace('MaterialExpression', '')]
    return q.split()


OUTS = {'TextureSample': ('', 'RGB', 'R', 'G', 'B', 'A', 'RGBA'), 'VertexColor': ('', 'R', 'G', 'B', 'A')}


def outs(a):
    k = type(a).__name__.replace('MaterialExpression', '')
    return ('',) + tuple(str(o.p['output_name']) for o in a.p['additional_outputs']) if k == 'Custom' else OUTS.get(k, ('',))


def connect(_, a, out, b, pin):
    assert out in outs(a), out
    ok = pin == '' or pin in pins(_, b)
    if ok:
        b.p.setdefault('_in', {})[pin] = a
    return ok


def s_desc(m):
    d = cls('StaticMeshDescription')()
    d.uvs = m.uvs
    return d


def compile_material(_, m):
    if FAULT.get('no_renderer'):
        raise Exception('MaterialEditingLibrary: materials are never compiled without a renderer')
    return []


def hit(m, v):
    """当たり判定を付ける。失敗をまねるときは付けない"""
    k = FAULT.get('collision')
    if k == 'raise':
        raise Exception('collision')
    if k:
        return False
    m.col = v
    return True


def complexity(_, m):
    T = cls('CollisionTraceFlag')
    return T.CTF_USE_DEFAULT if m.col is None else T.CTF_USE_COMPLEX_AS_SIMPLE if m.col == 'mesh' else T.CTF_USE_SIMPLE_AS_COMPLEX


def nanite(_, m, s, apply_changes=True):
    if FAULT.get('nanite'):
        raise Exception('nanite')
    m.nan = s


IMPL = {
    'StaticMeshEditorSubsystem.get_nanite_settings': lambda _, m: copy.deepcopy(m.nan),
    'StaticMeshEditorSubsystem.set_nanite_settings': nanite,
    'StaticMesh.get_static_mesh_description': lambda s, i=0: s_desc(s),
    'StaticMeshDescription.get_vertex_instance_count': lambda s: len(s.uvs),
    'MeshDescriptionBase.get_vertex_instance_count': lambda s: len(s.uvs),
    'StaticMeshDescription.get_vertex_instance_uv': lambda s, v, uv_index=0: Vec(s.uvs[v.id] + (0,)),
    'MaterialParameterCollection.get_vector_parameter_names': lambda s: [q.p['parameter_name'] for q in s.p.get('vector_parameters', [])],
    'MaterialParameterCollection.get_scalar_parameter_names': lambda s: [q.p['parameter_name'] for q in s.p.get('scalar_parameters', [])],
    'VertexInstanceID.import_text': lambda s, content: s.__dict__.__setitem__('id', int(content[9:-1])),
    'EditorAssetLibrary.does_asset_exist': lambda _, p: p.split('.')[0] in ASSETS or p.startswith('/Engine/'),
    'EditorAssetLibrary.load_asset': lambda _, p: ASSETS.get(p.split('.')[0]) or (new_asset(p, 'StaticMesh') if p.startswith('/Engine/') else None),
    'EditorAssetLibrary.rename_asset': rename,
    'EditorAssetLibrary.delete_asset': lambda _, p: bool(ASSETS.pop(p, None)),
    'EditorAssetLibrary.make_directory': lambda _, p: True,
    'EditorAssetLibrary.save_loaded_asset': lambda _, a, only_if_is_dirty=True: True,
    'EditorAssetLibrary.save_directory': lambda *_: True,
    'EditorAssetLibrary.does_directory_have_assets': lambda _, p, recursive=True: any(k.startswith(p) for k in ASSETS),
    'EditorAssetLibrary.list_assets': lambda _, p, r=True, f=False: [k + '.' + k.split('/')[-1] for k in ASSETS if k.startswith(p + '/')],
    'AssetToolsHelpers.get_asset_tools': lambda _: cls('AssetTools')(),
    'AssetTools.import_asset_tasks': imp,
    'AssetTools.create_asset': lambda _, n, p, c, f, calling_context=None, overwrite_existing=False: new_asset(p + '/' + n, c.__name__),
    'MaterialEditingLibrary.create_material_expression': lambda _, m, c, x=0, y=0: c(),
    'MaterialEditingLibrary.connect_material_expressions': connect,
    'MaterialEditingLibrary.connect_material_property': lambda _, a, out, p: (m_out(a, out, p), True)[1],
    'MaterialEditingLibrary.recompile_material': compile_material,
    'InterchangePipelineStackOverride.add_pipeline': lambda s, p: s.__dict__.__setitem__('pipes', [*s.pipes, p]),
    'StaticMeshEditorSubsystem.get_collision_complexity': complexity,
    'StaticMeshEditorSubsystem.get_simple_collision_count': lambda _, m: len(m.col[1]) if isinstance(m.col, tuple) else 0,
    'StaticMesh.get_material': lambda s, i: s.mats.get(i),
    'MaterialEditingLibrary.get_material_expression_input_names': pins,
    'LevelEditorSubsystem.new_level': lambda _, p, w=False: bool(new_asset(p, 'World')) if 'World' in API else bool(ASSETS.setdefault(p, Obj())),
    'LevelEditorSubsystem.load_level': lambda _, p: p in ASSETS,
    'LevelEditorSubsystem.save_current_level': lambda _: True,
    'EditorActorSubsystem.spawn_actor_from_class': spawn,
    'EditorActorSubsystem.get_all_level_actors': lambda _: list(ACTORS),
    'EditorActorSubsystem.destroy_actors': lambda _, a: [ACTORS.remove(x) for x in a] and True,
    'get_component_by_class': comp,
    'Paths.project_dir': lambda _: PROJECT,
    'Paths.convert_relative_path_to_full': lambda _, p, b='': p,
    'StaticMesh.set_material': lambda s, i, m: s.mats.__setitem__(i, m),
}


def m_out(a, out, p):
    assert out in outs(a), out


class BasouBuildLibrary:
    @staticmethod
    def get_mesh_extent(m):
        return Vec([v / 2 for v in m.bounds]), Vec(m.origin)

    @staticmethod
    def set_box_collision(m, c, h, y):
        assert len(c) == len(h) == len(y) > 0
        return hit(m, ('box', c, h, y))

    @staticmethod
    def set_mesh_collision(m):
        return hit(m, 'mesh')

    @staticmethod
    def clear_collision(m):
        return hit(m, ('none', ()))


class Vec:
    def __init__(self, v):
        self.x, self.y, self.z = v


def make(project):
    global PROJECT
    PROJECT = project
    u = types.ModuleType('unreal')
    actor = cls('Actor')

    class BasouInstanceGroup(actor):
        def setup(self, mesh, xf, mid, collide, cull):
            assert mesh is not None and isinstance(mid, Name) and isinstance(cull, float)
            self.xf, self.mid, self.collide = xf, mid, collide

        def set_breakable(self, kind, mass):
            assert isinstance(kind, Name) and kind in ('glass', 'wood', 'shoji', 'tile', 'pot', 'light')
            self.kind = kind

    class BasouDoor(actor):
        def setup(self, mesh, slide, hinge):
            assert mesh is not None and isinstance(hinge, float)
            self.slide, self.hinge = slide, hinge

    class BasouCrossing(actor):
        def setup(self, bar, a, b, bell):
            assert bar is not None and isinstance(bell, bool)
            self.lamps, self.bell = (a, b), bell

    class Name(str):
        pass
    API['BasouInstanceGroup'] = API['BasouDoor'] = API['BasouCrossing'] = {'base': 'Actor', 'props': [], 'methods': {}, 'enums': [], 'ctor': []}
    own = dict(BasouInstanceGroup=BasouInstanceGroup, BasouDoor=BasouDoor, BasouCrossing=BasouCrossing, Name=Name, BasouBuildLibrary=BasouBuildLibrary,
               log=lambda s: LOGS.append(('i', s)), log_warning=lambda s: LOGS.append(('w', s)), log_error=lambda s: LOGS.append(('e', s)),
               get_editor_subsystem=lambda c: c())
    for k, v in own.items():
        setattr(u, k, v)
    u.__getattr__ = cls
    sys.modules['unreal'] = u
    return u
