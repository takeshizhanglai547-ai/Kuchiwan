"""tools/ue5_test_import.py - test ue5/import_overhaul.py and ue5/make_preview_level.py WITHOUT Unreal.

    python3 tools/ue5_test_import.py [--audio DIR]         (needs only the standard library)
    python3 tools/ue5_test_import.py --make-api <unreal.py from the PyPI package unreal-stub 0.3 (UE 5.6.0)>

The stand-in `unreal` module is STRICT: classes, methods, property names, enum values and argument counts come from
tools/ue5_api56.json, a cut-out of the published UE 5.6 Python API. A misspelt name fails here as it would there.
What it cannot show: what Unreal really does with a call, and changes made in 5.7.
"""
import json
import os
import re
import shutil
import sys
import tempfile
import types

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
API = os.path.join(ROOT, 'tools', 'ue5_api56.json')
SCRIPTS = [os.path.join(ROOT, 'ue5', f) for f in ('import_overhaul.py', 'make_preview_level.py')]


def make_api(stub):
    """Index the stub and keep the classes the scripts name, their bases and what they reach through properties."""
    C, cur = {}, None
    for line in open(stub, encoding='utf-8', errors='replace'):
        m = re.match(r'class (\w+)\(?([\w, .]*)\)?:', line)
        if m:
            cur = C[m[1]] = {'b': [b.strip() for b in m[2].split(',') if b.strip()], 'p': {}, 'm': {}, 'e': []}
            continue
        if cur is None or not line.startswith(' '):
            continue
        m = re.match(r"\s+- ``(\w+)`` \((.*?)\):\s*\[([\w-]+)\]", line)
        if m:
            cur['p'][m[1]] = [m[2], m[3]]
        m = re.match(r'    def (\w+)\((.*)', line)
        if m:
            cur['m'][m[1]] = m[2].strip()
        m = re.match(r'    ([A-Z][A-Z0-9_]*)\s*[:=]', line)
        if m:
            cur['e'].append(m[1])
    text = ''.join(open(f, encoding='utf-8').read() for f in SCRIPTS)
    need = set(re.findall(r'unreal\.([A-Z]\w+)', text)) | {'StaticMaterial', 'BodySetup', 'Box', 'World', 'Package', 'AssetTools', 'SoundClassProperties', 'StaticMeshActor',
                                                          'Texture2D', 'SoundWave', 'FbxStaticMeshImportData', 'SoundAttenuationSettings', 'PostProcessSettings'}
    keep, unknown = {}, sorted(n for n in need if n not in C and not n.startswith('IWO'))
    while need:
        n = need.pop()
        if n in C and n not in keep:
            keep[n] = C[n]
            need |= set(C[n]['b'])
    json.dump({'_note': 'Cut-out of the UE 5.6.0 Python API (names and signatures only), from the PyPI package unreal-stub 0.3', 'classes': keep}, open(API, 'w'), separators=(',', ':'), sort_keys=True)
    print(f'{len(keep)} classes -> {API}; named in the scripts but not in 5.6: {unknown or "none"}')


# ============================================================================ the stand-in module
class Fake(types.ModuleType):
    def __init__(self, api, world):
        super().__init__('unreal')
        self.__dict__.update(api=api, world=world, made={})

    def __getattr__(self, name):
        if name.startswith('__'):
            raise AttributeError(name)
        if name in ('log', 'log_warning', 'log_error'):
            return lambda m: self.world.log.append((name, m))
        if name == 'get_editor_subsystem':
            return lambda cls: self.world.single(cls)
        if name.startswith('IWO') and self.world.rows:
            cls = type(name, (), {'static_struct': classmethod(lambda c: 'struct ' + c.__name__)})
            return self.made.setdefault(name, cls)
        if name not in self.api:
            raise AttributeError(f"module 'unreal' has no attribute '{name}'")
        if name not in self.made:
            bases = tuple(getattr(self, b) for b in self.api[name]['b'] if b in self.api) or (Obj,)
            cls = type(name, bases, {'_n': name, '_u': self})
            for e in self.api[name]['e']:
                setattr(cls, e, f'{name}.{e}')
            for k in ('SystemLibrary', 'EditorAssetLibrary', 'MaterialEditingLibrary', 'AssetToolsHelpers', 'Paths', 'EditorLoadingAndSavingUtils', 'DataTableFunctionLibrary'):
                if name == k:
                    for m in self.api[name]['m']:
                        setattr(cls, m, staticmethod(self.world.static(name, m, self.api[name]['m'][m])))
            self.made[name] = cls
        return self.made[name]


def chain(api, n):
    out, q = [], [n]
    while q:
        k = q.pop(0)
        if k in api:
            out.append(k)
            q += api[k]['b']
    return out


def count_args(sig, args, kw, what):
    """TypeError like Python would raise it, from the signature text of the API file."""
    names = [a.split(':')[0].split('=')[0].strip() for a in re.split(r',\s*(?![^\[(]*[\])])', sig.rsplit(')', 1)[0]) if a.strip()]
    need = [a for a in re.split(r',\s*(?![^\[(]*[\])])', sig.rsplit(')', 1)[0]) if '=' not in a]
    skip = 1 if names and names[0] in ('self', 'cls') else 0
    if len(args) + len(kw) > len(names) - skip or len(args) + len(kw) < len(need) - skip or any(k not in names for k in kw):
        raise TypeError(f'{what}({sig}: called with {len(args)} arguments {list(kw)}')


class Obj:
    _n = 'Object'

    def __init__(self, *a, **k):
        d = self.__dict__
        d['v'] = {}
        d['name'] = ''
        if self._n in ('Vector', 'LinearColor', 'Quat'):
            d['v'].update(zip(('x', 'y', 'z', 'w') if self._n != 'LinearColor' else ('r', 'g', 'b', 'a'), a))
        elif self._n == 'Rotator':
            d['v'].update({'roll': 0, 'pitch': 0, 'yaw': 0, **k})
        elif self._n in ('Name', 'Text'):
            d['v']['s'] = a[0]

    def __str__(self):
        return self.v.get('s', super().__repr__())

    def _has(self, name, write=False):
        for c in chain(self._u.api, self._n):
            p = self._u.api[c]['p'].get(name)
            if p:
                if write and p[1] == 'Read-Only':
                    raise Exception(f'{self._n}.{name} is read-only')
                return p
        raise Exception(f"{self._n}: Failed to find property '{name}' for attribute '{name}'")

    def set_editor_property(self, name, value):
        self._has(name, True)
        self.v[name] = value

    def get_editor_property(self, name):
        t = self._has(name)[0]
        if name not in self.v:
            self.v[name] = [] if t.startswith('Array') else getattr(self._u, t)() if t in self._u.api and not self._u.api[t]['e'] else None
        return self.v[name]

    def __add__(self, o):
        return self._u.Vector(*(self.v[k] + o.v[k] for k in 'xyz'))

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def __getattr__(self, name):
        d = self.__dict__
        if name in d.get('v', {}):
            return d['v'][name]
        for c in chain(self._u.api, self._n):
            if name in self._u.api[c]['m']:
                sig = self._u.api[c]['m'][name]

                def call(*a, **k):
                    count_args(sig, a, k, f'{self._n}.{name}')
                    return self._u.world.method(self, name, a, k)
                return call
            if name in self._u.api[c]['p']:
                return self.get_editor_property(name)
        raise AttributeError(f"'{self._n}' object has no attribute '{name}'")


class World:
    """The content browser, the importer and the open level, as far as the scripts need them."""

    def __init__(self, pack, api, rows=False, scale=1.0, dirty=(), open_level='/Game/Prototype/L_Main'):
        self.pack, self.rows, self.scale, self.dirty, self.open_level = pack, rows, scale, list(dirty), open_level
        self.assets, self.meta, self.log, self.singles, self.imports, self.touched = {}, {}, [], {}, [], []
        self.levels = {open_level: []}
        self.models = json.load(open(os.path.join(pack, 'data', 'models.json'), encoding='utf-8'))
        self.u = Fake(api, self)
        main = self.new('StaticMeshActor', 'Floor')
        main.v['tags'] = []
        self.levels[open_level].append(main)

    def new(self, cls, name=''):
        o = getattr(self.u, cls)()
        o.__dict__['name'] = name
        return o

    def single(self, cls):
        return self.singles.setdefault(cls._n, cls())

    def put(self, path, obj):
        self.touched.append(path)
        obj.__dict__.update(name=path.rsplit('/', 1)[1], path=path)
        self.assets[path] = obj

    # -------------------------------------------------- libraries
    def static(self, cls, name, sig):
        def call(*a, **k):
            count_args(sig, a, k, f'{cls}.{name}')
            f = getattr(self, f's_{name}', None)
            return f(*a, **k) if f else None
        return call

    def s_get_asset_tools(self):
        return self.new('AssetTools')

    def s_project_dir(self):
        return os.path.dirname(self.pack) + '/'

    def s_convert_relative_path_to_full(self, p, base=''):
        return p

    def s_get_engine_version(self):
        return '5.6.0-stand-in'

    def s_get_console_variable_bool_value(self, n):
        return True

    def s_does_asset_exist(self, p):
        return p in self.assets

    def s_does_directory_exist(self, p):
        return any(a.startswith(p + '/') for a in self.assets)

    def s_load_asset(self, p):
        p = p.split('.')[0]
        if p.startswith('/Engine/'):
            return self.new('StaticMesh', p)
        return self.assets.get(p)

    def s_list_assets(self, d, recursive=True, include_folder=False):
        return [f'{p}.{p.rsplit("/", 1)[1]}' for p in self.assets if p.startswith(d + '/') and (recursive or '/' not in p[len(d) + 1:])]

    def s_rename_asset(self, a, b):
        self.put(b, self.assets.pop(a))
        return True

    def s_save_loaded_asset(self, a, only_if_is_dirty=True):
        self.touched.append(a.path)
        return True

    def s_set_metadata_tag(self, a, k, v):
        self.meta[(a.path, k)] = v

    def s_get_metadata_tag(self, a, k):
        return self.meta.get((a.path, k), '')

    def s_create_material_expression(self, mat, cls, x=0, y=0):
        mat.__dict__.setdefault('nodes', []).append(cls._n)
        return cls()

    def s_connect_material_property(self, e, out, prop):
        return True

    def s_connect_material_expressions(self, a, ao, b, bi):
        return True

    def s_fill_data_table_from_csv_file(self, t, f, s=None):
        t.__dict__['filled'] = os.path.basename(f)
        return True

    def s_get_dirty_map_packages(self):
        return [self.new('Package', d) for d in self.dirty]

    def s_get_dirty_content_packages(self):
        return []

    # -------------------------------------------------- methods of objects
    def method(self, o, name, a, k):
        f = getattr(self, f'm_{name}', None)
        return f(o, *a, **k) if f else None

    def m_get_name(self, o):
        return o.name

    def m_get_path_name(self, o):
        return o.__dict__.get('path', o.name) + '.x'

    def m_create_asset(self, o, name, folder, cls, factory, *_):
        x = cls()
        if cls._n == 'DataTable' and not factory.v.get('struct'):
            raise Exception('a DataTable needs a struct')
        self.put(f'{folder}/{name}', x)
        return x

    def mesh(self, folder, name, want, slots):
        m = self.new('StaticMesh')
        s = self.scale * m._u.world.import_scale
        m.__dict__.update(box=[[c * s for c in want['min_cm']], [c * s for c in want['max_cm']]], tris=want['tris'], set={})
        m.v['static_materials'] = []
        for x in slots:
            sm = self.new('StaticMaterial')
            sm.v['material_slot_name'] = x
            m.v['static_materials'].append(sm)
        self.put(f'{folder}/{name}', m)
        return f'{folder}/{name}.{name}'

    def m_import_asset_tasks(self, o, tasks):
        for t in tasks:
            src, folder, out = t.v['filename'], t.v['destination_path'], []
            assert os.path.isfile(src), src
            assert t.v['automated'] is True
            base = os.path.splitext(os.path.basename(src))[0]
            name = t.v.get('destination_name') or base
            self.imports.append(base)
            if src.endswith('.wav'):
                w = self.new('SoundWave')
                w.v['duration'] = 1.0
                self.put(f'{folder}/{name}', w)
                out = [f'{folder}/{name}.{name}']
            elif src.endswith('.fbx'):
                sm = t.v['options'].get_editor_property('static_mesh_import_data').v
                assert sm['convert_scene_unit'] is True
                self.import_scale = sm['import_uniform_scale']
                if base.startswith('SM_Arena'):
                    kit = 'Kit' in base
                    for n, w in self.models['arena_kit' if kit else 'arena_structures'].items():
                        out.append(self.mesh(folder, n if kit else f'{base}_{n}', w, ['M_steel']))          # both naming habits
                else:
                    unit = base[3:].replace('_Debris', '')
                    m = self.models[unit]
                    if sm['combine_meshes']:
                        out.append(self.mesh(folder, name, m, m['materials']))
                    else:
                        parts = ['debris_0_geo'] if base.endswith('_Debris') else [p for j in m['joints'].values() for p in j['meshes']]
                        out = [self.mesh(folder, f'{base}_{p}', m, m['materials'][:1]) for p in parts]
            else:
                self.put(f'{folder}/{name}', self.new('Texture2D') if 'Texture2D' in self.u.api else self.new('Object'))
                out = [f'{folder}/{name}.{name}']
            t.v['imported_object_paths'] = out

    def m_get_bounding_box(self, m):
        b = self.new('Box')
        b.v['min'], b.v['max'] = self.u.Vector(*m.box[0]), self.u.Vector(*m.box[1])
        return b

    def m_get_num_triangles(self, m, lod):
        return m.tris

    def m_set_material(self, m, i, mat):
        if mat is None:
            raise Exception('no material')
        m.__dict__.setdefault('set', {})[i] = mat.name

    def m_should_cancel(self, o):
        return False

    # level
    def m_is_in_play_in_editor(self, o):
        return False

    def m_get_editor_world(self, o):
        return self.new('World', self.open_level)

    def m_new_level(self, o, path, *_):
        self.levels[path] = []
        self.open_level = path
        self.assets[path] = self.new('World', path)
        self.touched.append(path)
        return True

    def m_load_level(self, o, path):
        self.open_level = path
        return True

    def m_save_current_level(self, o):
        self.touched.append(self.open_level)
        return True

    def m_get_all_level_actors(self, o):
        return list(self.levels[self.open_level])

    def _spawn(self, what, loc, rot):
        a = self.new(what._n if isinstance(what, type) else 'StaticMeshActor')
        a.__dict__.update(loc=loc, rot=rot, mesh=None if isinstance(what, type) else what.name, comps={})
        self.levels[self.open_level].append(a)
        return a

    def m_spawn_actor_from_class(self, o, c, loc, rot=None, transient=False):
        return self._spawn(c, loc, rot)

    def m_spawn_actor_from_object(self, o, c, loc, rot=None, transient=False):
        return self._spawn(c, loc, rot)

    def m_destroy_actor(self, o, a):
        self.levels[self.open_level].remove(a)
        return True

    def m_set_actor_label(self, a, label, *_):
        a.__dict__['label'] = label

    def m_get_component_by_class(self, a, cls):
        return a.comps.setdefault(cls._n, cls())

    def m_set_intensity(self, c, v):
        c.v['intensity'] = v

    def m_rotator(self, q):
        import math
        x, y, z, w = (q.v[k] for k in 'xyzw')
        return self.u.Rotator(yaw=math.degrees(math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))))


# ============================================================================ tests
passed = 0


def check(ok, what):
    global passed
    if not ok:
        raise SystemExit(f'UE5 IMPORT TEST FAILED: {what}')
    passed += 1


def load(world, path, name):
    import importlib.util
    sys.modules['unreal'] = world.u
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def problems(w):
    return [m for k, m in w.log if k != 'log']


def main():
    api = json.load(open(API))['classes']
    named = set(re.findall(r'unreal\.([A-Z]\w+)', ''.join(open(f).read() for f in SCRIPTS)))
    lost = [n for n in named if n not in api and not n.startswith('IWO')]
    check(not lost, f'classes that are not in the UE 5.6 API: {lost}')
    tmp = tempfile.mkdtemp(prefix='iwo_')
    try:
        pack = os.path.join(tmp, 'IronwakeOverhaul')
        os.makedirs(os.path.join(pack, 'audio'))
        for f in SCRIPTS:
            shutil.copy(f, pack)
        os.symlink(os.path.join(ROOT, 'ue5', 'data'), os.path.join(pack, 'data'))
        os.symlink(os.path.join(ROOT, 'ue5', 'assets'), os.path.join(pack, 'assets'))
        script, preview = (os.path.join(pack, os.path.basename(f)) for f in SCRIPTS)
        run = lambda w, *a: load(w, script, 'import_overhaul').main(list(a))

        # ---- plain functions
        m = load(World(pack, api), script, 'import_overhaul')
        check(m.parse_args([]) == (list(m.STEPS), False, []) and m.parse_args(['data', 'AUDIO', 'force']) == (['audio', 'data'], True, []), 'arguments')
        check(m.parse_args(['levle'])[0] == [] and m.parse_args(['levle'])[2] == ['levle'], 'an unknown word must not import everything')
        for bad in ('/Game/Ironwake', '/Game/IronwakeOverhaul2/x', '/Game/Prototype/BP_Mech', ROOT, '/Game/IronwakeOverhaul/../Ironwake'):
            try:
                m.own(bad)
                check(False, f'own() let {bad} through')
            except RuntimeError:
                check(True, '')
        check([m.tex_kind(f'T_x_{k}.png') for k in ('BC', 'N', 'ORM', 'E', 'Decal_BC')] == [(True, 'TC_DEFAULT'), (False, 'TC_NORMALMAP'), (False, 'TC_MASKS'), (True, 'TC_DEFAULT'), (True, 'TC_DEFAULT')], 'texture kinds')
        check([m.slot_set(s, ['A', 'B']) for s in ('M_mech_player_A_glow', 'M_mech_player_B_glow', 'M_mech_player_decal', 'M_mech_player_B')] == ['A', 'B', 'decal', 'B'], 'slots')
        check(m.slot_set('M_enemy_heavy_glow', ['']) == '', 'slot of a one-set model')
        layout = json.load(open(os.path.join(ROOT, 'ue5/assets/Arena/arena_layout.json')))
        for names, pre in ((layout['pieces'], 'SM_Arena_Kit_K_'), (layout['pieces'], 'K_'), (layout['uniques'], 'SM_Arena_Unique_'), (layout['uniques'], '')):
            got = m.match_names([pre + n for n in names], list(names))
            check(got == {n: pre + n for n in names}, f'arena names with prefix {pre!r}')
        want = ([-10, -20, 0], [10, 50, 100])
        c = lambda lo, hi: m.compare_bounds(lo, hi, *want)
        check(c([-10, -20.5, 0], [10, 50, 100]) == '' and 'too small' in c([-.1, -.2, 0], [.1, .5, 1]) and 'too large' in c([-1000, -2000, 0], [1000, 5000, 10000]), 'size check')
        check('Y axis' in c([-10, -50, 0], [10, 20, 100]) and 'differs' in c([-10, -20, 0], [10, 50, 150]), 'mirror check')
        jobs = m.sound_jobs(os.path.join(pack, 'data'), os.path.join(pack, 'audio'))
        check(len(jobs) == len({j['name'] for j in jobs}) and all(re.fullmatch(r'S_[A-Za-z0-9_]+', j['name']) for j in jobs), 'sound names')
        loops = {j['name'] for j in jobs if j['loop']}
        check('S_MUS_act1_Calm' in loops and 'S_MUS_victory_Full' not in loops and 'S_SFX_amb_dusk_01' in loops and 'S_SFX_rifle_01' not in loops, 'looping flags')
        check(m.falloff_db(2200, 60000) == round(20 * __import__('math').log10(2200 / 62200), 2), 'falloff')
        n_jobs = len(jobs)

        # ---- first run without audio
        w = World(pack, api)
        code = run(w)
        real = [p for p in problems(w) if 'sound files are not on the disk' not in p]
        check(code == 0 and not real, f'first run: {real[:6]}')
        check(all(t.startswith('/Game/IronwakeOverhaul/') for t in w.touched), f'wrote outside: {[t for t in w.touched if not t.startswith("/Game/IronwakeOverhaul/")][:3]}')
        check(len(w.levels['/Game/Prototype/L_Main']) == 1 and w.open_level == '/Game/Prototype/L_Main', 'the open level was touched')
        for unit in ('mech_player', 'mech_boss', 'enemy_heavy', 'enemy_mt', 'enemy_drone', 'enemy_relay'):
            sm = w.assets.get(f'/Game/IronwakeOverhaul/Models/{unit}/SM_{unit}')
            check(sm is not None and len(sm.set) == len(sm.v['static_materials']), f'{unit}: material slots')
            check(any('decal' in v.lower() for v in sm.set.values()), f'{unit}: no decal material')
            for k in ('N', 'ORM'):
                t = [a for p, a in w.assets.items() if f'/{unit}/Textures/' in p and p.endswith('_' + k)]
                check(t and all(x.v['srgb'] is False for x in t), f'{unit}: {k} must not be sRGB')
        check(w.assets['/Game/IronwakeOverhaul/Models/mech_player/SM_mech_player'].set == {0: 'MI_IWO_mech_player_A', 1: 'MI_IWO_mech_player_B', 2: 'MI_IWO_mech_player_Decal'}, 'player materials')
        check(sum(p.startswith('/Game/IronwakeOverhaul/Arena/Kit/') for p in w.assets) == len(layout['pieces']), 'arena kit')
        n_assets, n_imports = len(w.assets), len(w.imports)

        # ---- second run: nothing to do; an edited material instance survives
        w.log.clear()
        w.touched.clear()
        run(w)
        check(len(w.imports) == n_imports and len(w.assets) == n_assets and not w.touched, f'second run imported or saved again: {w.imports[n_imports:][:3]} {w.touched[:3]}')
        run(w, 'models', 'force')
        check(len(w.imports) > n_imports and len(w.assets) == n_assets, 'force must replace, not add')

        # ---- audio: three files present, the rest reported
        for sub, name in (('music', 'S_MUS_act1_Full'), ('music', 'S_MUS_act1_Calm'), ('sfx', 'S_SFX_rifle_01'), ('vo', 'S_VO_start')):
            os.makedirs(os.path.join(pack, 'audio', sub), exist_ok=True)
            open(os.path.join(pack, 'audio', sub, name + '.wav'), 'wb').write(name.encode())
        w = World(pack, api)
        check(run(w, 'audio') == 0 and len(problems(w)) == 1 and str(n_jobs - 4) in problems(w)[0], f'missing sounds are reported once: {problems(w)[:3]}')
        a = lambda p: w.assets['/Game/IronwakeOverhaul/Audio/' + p]
        check(a('Music/S_MUS_act1_Full').v['looping'] is True and a('SFX/S_SFX_rifle_01').v['looping'] is False, 'looping')
        check(a('Music/S_MUS_act1_Full').v['sound_class_object'].name == 'SC_IWO_Music' and a('SFX/S_SFX_rifle_01').v['attenuation_settings'].name == 'SA_IWO_22m', 'class and falloff')
        check('pier' in str(a('Voice/S_VO_start').v['subtitles'][0].v['text']), 'subtitle')

        # ---- importer that ignores the unit in the file
        w = World(pack, api, scale=0.01)
        code = run(w, 'models', 'arena')
        check(code == 0 and any('importing again with scale 100' in p for p in problems(w)) and not any(k == 'log_error' for k, _ in w.log), f'scale rescue: {problems(w)[:3]}')

        # ---- data tables only with the C++ rows
        w = World(pack, api)
        check(run(w, 'data') == 0 and not any('/Data/' in p for p in w.assets), 'no tables without structs')
        w = World(pack, api, rows=True)
        check(run(w, 'data') == 0 and sum('/Data/DT_IWO_' in p for p in w.assets) == len([f for f in os.listdir(pack + '/data') if f.startswith('DT_')]), f'tables: {problems(w)[:2]}')

        # ---- preview level
        pm = lambda w, *a: load(w, preview, 'make_preview_level').main(list(a))
        w = World(pack, api, dirty=['/Game/Prototype/L_Main'])
        run(w)
        check(pm(w) == 1 and w.open_level == '/Game/Prototype/L_Main' and len(w.levels['/Game/Prototype/L_Main']) == 1, 'must refuse with unsaved work')
        w = World(pack, api)
        check(pm(w) == 1 and not w.levels.get('/Game/IronwakeOverhaul/Maps/L_Overhaul_Preview'), 'must refuse without the arena')
        run(w)
        w.log.clear()
        check(pm(w, 'storm') == 0 and not problems(w), f'preview: {problems(w)[:4]}')
        L = w.levels['/Game/IronwakeOverhaul/Maps/L_Overhaul_Preview']
        check(len(w.levels['/Game/Prototype/L_Main']) == 1, 'the prototype level was changed')
        want_n = len(layout['instances']) + len(layout['uniques']) + len(layout['markers']) + len(layout['fx']) + 1 + 6 + 5
        check(len(L) == want_n, f'{len(L)} actors, expected {want_n}')
        ps = next(x for x in L if x._n == 'PlayerStart')
        check(ps.rot.v['yaw'] == 90.0 and ps.loc.v['y'] < -20000, 'the player starts in the south and looks north (+Y)')
        sun = next(x for x in L if x._n == 'DirectionalLight')
        moods = json.load(open(pack + '/data/moods.json'))['moods']
        check(sun.comps['DirectionalLightComponent'].v['intensity'] == moods['storm']['unreal']['sun']['intensity_lux'] and sun.rot.v['pitch'] == -13, 'sun')
        fog = next(x for x in L if x._n == 'ExponentialHeightFog').comps['ExponentialHeightFogComponent'].v
        check(fog['second_fog_data'].v['fog_density'] == moods['storm']['unreal']['height_fog']['second_fog_density'], 'second fog layer')
        for name in ('night', 'furnace', 'dusk'):
            check(pm(w, 'mood', name) == 0 and len(w.levels[w.open_level]) == want_n, f'mood {name} must replace the old one')
        check(pm(w) == 0 and len(w.levels[w.open_level]) == want_n, 'building twice must not double the actors')
        check(pm(w, 'strom') == 1, 'unknown mood')
        for f in ('import_overhaul.py', 'make_preview_level.py'):
            body = open(os.path.join(pack, f)).read()
            for word in ('delete_asset', 'delete_directory', 'delete_loaded', "'/Game/Ironwake'", 'save_all_dirty', 'shutil', 'os.remove'):
                check(word not in body, f'{f} contains {word}')
    finally:
        shutil.rmtree(tmp)
    print(f'UE5 IMPORT TEST PASSED ({passed} checks, API names from UE 5.6; NOT run in Unreal)')


if '--make-api' in sys.argv:
    make_api(sys.argv[sys.argv.index('--make-api') + 1])
else:
    main()
