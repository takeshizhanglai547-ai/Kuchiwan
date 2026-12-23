"""
IRONWAKE OVERHAUL -> Unreal Engine 5: import this pack into its OWN content folder.

!!! UNVERIFIED IN UNREAL !!!  This script has never run inside Unreal. It was tested in a container against a
stand-in for the `unreal` module that knows the class, method and property names of the published UE 5.6 Python API
(tools/ue5_test_import.py), so the NAMES exist in 5.6; what the calls DO, and any change in 5.7, is not tested.
"CHECK:" marks the behaviour that is uncertain. Every step is wrapped: a failure is logged and the rest goes on.

WHAT IT NEVER DOES
  * It never writes, renames or deletes anything outside /Game/IronwakeOverhaul (function own() enforces it).
  * It never places, changes or deletes actors in a level you have open. Only make_preview_level.py makes a
    level, and that level is a new one: /Game/IronwakeOverhaul/Maps/L_Overhaul_Preview.
  * It does not change project settings, Blueprints or maps of the project.

HOW TO RUN   Tools > Execute Python Script... > IronwakeOverhaul/import_overhaul.py
  or, in the Output Log with the box switched to "Cmd":
      py "<project folder>/IronwakeOverhaul/import_overhaul.py"              everything
      py "<project folder>/IronwakeOverhaul/import_overhaul.py" audio data   only these steps
  Steps: models arena audio data moods.   Extra word "force": import again even when nothing changed.
  Safe to repeat: a file that has not changed is skipped; materials you edited are kept.

RESULT   Output Log lines "[IWO]" and the text file IronwakeOverhaul/import_report.txt (send that to the AI).

CONTENT  (/Game/IronwakeOverhaul/...)
  Models/<Unit>/SM_*             whole models, one mesh each       Models/<Unit>/Parts/   the same model in parts
  Models/<Unit>/Textures/T_*     Models/<Unit>/MI_*                Materials/M_IWO_*      four simple masters
  Arena/Kit, Arena/Structures    SM_Arena_*                        Arena/Materials/MI_IWO_Arena_*
  Audio/Music S_MUS_*  Audio/SFX S_SFX_*  Audio/Voice S_VO_*       Audio/Settings SC_IWO_* (class) SA_IWO_* (falloff)
  Data/DT_IWO_*                  only when the optional C++ row structs exist (see cpp_optional/)

UNITS  FBX files are centimetres. Models face +Y after import: rotate the mesh component -90 degrees in a Blueprint.
"""
import csv
import json
import math
import os
import sys
import zlib

try:
    import unreal
except ImportError:            # outside the editor: only the plain functions below can be used (tests)
    unreal = None

ROOT = '/Game/IronwakeOverhaul'
STEPS = ('models', 'arena', 'audio', 'data', 'moods')
SOURCE_TAG = 'IWO_Source'       # metadata on every imported asset: checksum of the file it came from
SWITCH_OFF_INTERCHANGE_FBX = True   # use the classic FBX importer during this script (see classic_fbx)
VOLUME_ON_WAVE = True           # write the game's mix level into SoundWave.Volume (MetaSounds ignore it: use the table)

LOG = []
SCALE = [1.0]                   # changed by step_models when the first model arrives 100 times too small or large


# ============================================================================ plain functions (no Unreal needed)
def own(path):
    """Every content path goes through here. Anything outside the pack's folder is a programming error."""
    if path != ROOT and not path.startswith(ROOT + '/'):
        raise RuntimeError(f'refused: {path} is outside {ROOT}')
    if '..' in path or ' ' in path:
        raise RuntimeError(f'refused: bad path {path}')
    return path


def parse_args(argv):
    """-> (steps in fixed order, force, unknown words)"""
    words = [a.strip().lower() for a in argv if a.strip()]
    unknown = [w for w in words if w not in STEPS and w != 'force']
    steps = [s for s in STEPS if s in words] or ([] if unknown else list(STEPS))
    return steps, 'force' in words, unknown


def read_csv(path):
    with open(path, encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def checksum(path, extra=''):
    c = zlib.crc32(extra.encode())
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            c = zlib.crc32(block, c)
    return f'{c & 0xffffffff:08x}'


def tex_kind(name):
    """texture file name -> (sRGB, compression setting name)"""
    stem = os.path.splitext(os.path.basename(name))[0]
    for suffix, kind in (('_ORM', (False, 'TC_MASKS')), ('_BC', (True, 'TC_DEFAULT')), ('_N', (False, 'TC_NORMALMAP')),
                         ('_E', (True, 'TC_DEFAULT')), ('_M', (False, 'TC_MASKS')), ('_H', (False, 'TC_GRAYSCALE'))):
        if stem.endswith(suffix):
            return kind
    return (True, 'TC_DEFAULT')


def slot_set(slot, sets):
    """Material slot name -> texture set: 'decal', one of `sets` ('A', 'B'), or the first set.
    Handles M_mech_player_A_glow, M_enemy_mt, M_enemy_mt_decal and names with an importer prefix or suffix."""
    low = slot.lower() + '_'
    if 'decal' in low:
        return 'decal'
    for s in sets:
        if s and f'_{s.lower()}_' in low:
            return s
    return sets[0]


def match_names(found, wanted, prefixes=('', 'K_')):
    """{wanted: found name}. The importer may call node "K_crane" "K_crane" or "SM_Arena_Kit_K_crane"; the longest
    wanted name wins, so "u1381_gantrydeck" never takes "u1382_gantrydeck_decals"."""
    out, used = {}, set()
    for w in sorted(wanted, key=len, reverse=True):
        for f in found:
            if f in used:
                continue
            if any(f == p + w or f.endswith('_' + p + w) for p in prefixes) or f == 'SM_Arena_' + w:
                out[w] = f
                used.add(f)
                break
    return out


def compare_bounds(got_min, got_max, want_min, want_max, tol=2.0):
    """'' when the imported size is right, else a plain-language reason (cm)."""
    near = lambda a, b, t: all(abs(x - y) <= t for x, y in zip(a, b))
    size = max(w - v for v, w in zip(want_min, want_max))
    t = max(tol, size * 0.01)
    if near(got_min, want_min, t) and near(got_max, want_max, t):
        return ''
    for k, what in ((100.0, '100 times too large'), (0.01, '100 times too small'), (2.54, 'scaled by 2.54 (inches)')):
        if near(got_min, [v * k for v in want_min], t * k) and near(got_max, [v * k for v in want_max], t * k):
            return what
    if near([got_min[0], -got_max[1], got_min[2]], want_min, t) and near([got_max[0], -got_min[1], got_max[2]], want_max, t):
        return 'mirrored: front and back are swapped (Y axis)'
    if near([-got_max[0], got_min[1], got_min[2]], want_min, t) and near([-got_min[0], got_max[1], got_max[2]], want_max, t):
        return 'mirrored: left and right are swapped (X axis)'
    r = lambda a: [round(x) for x in a]
    return f'size differs: got {r(got_min)}..{r(got_max)}, expected {r(want_min)}..{r(want_max)} cm'


def sound_jobs(data_dir, audio_dir):
    """Every sound the pack knows: dicts(name, file, folder, loop, volume, bus, radius_cm, text). `file` may not exist
    (an audio zip was not extracted); the caller reports that."""
    out = []
    for c in read_csv(os.path.join(data_dir, 'DT_MusicCues.csv')):
        for key in ('Full', 'Calm'):
            if c[key]:
                out.append(dict(name=c[key], file=os.path.join(audio_dir, 'music', c[key] + '.wav'), folder='Music', loop=c['Loop'] == 'true',
                                volume=1.0, bus='music', radius_cm=0.0, text=''))
    for s in read_csv(os.path.join(data_dir, 'DT_SoundEvents.csv')):
        for w in json.loads(s['Waves']):
            out.append(dict(name=w, file=os.path.join(audio_dir, 'sfx', w + '.wav'), folder='SFX', loop=s['Loop'] == 'true',
                            volume=float(s['Volume']), bus=s['Bus'], radius_cm=float(s['FullVolumeRadius_cm'] or 0) if s['Spatial'] == 'true' else 0.0, text=''))
    for r in read_csv(os.path.join(data_dir, 'DT_RadioLines.csv')):
        if r['Wave']:
            out.append(dict(name=r['Wave'], file=os.path.join(audio_dir, 'vo', r['Wave'] + '.wav'), folder='Voice', loop=False,
                            volume=1.0, bus='voice', radius_cm=0.0, text=r['TextEn']))
    return out


def falloff_db(radius, falloff):
    """Level in dB at the outer edge for the game's gain = R / distance."""
    return round(20.0 * math.log10(radius / (radius + falloff)), 2)


def bus_class(bus):
    """game mixer bus -> sound class asset"""
    return {'music': 'SC_IWO_Music', 'voice': 'SC_IWO_Voice', 'ui': 'SC_IWO_UI', 'amb': 'SC_IWO_Ambience', 'bed': 'SC_IWO_Ambience',
            'stinger': 'SC_IWO_Stinger', 'impact': 'SC_IWO_Impact'}.get(bus, 'SC_IWO_SFX')


def pack_dir():
    here = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else ''
    cands = [here] if here else []
    if unreal is not None:
        proj = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
        cands += [os.path.join(proj, 'IronwakeOverhaul'), os.path.join(proj, 'ue5')]
    for c in cands:
        if os.path.isfile(os.path.join(c, 'data', 'models.json')):
            return c
    return None


# ============================================================================ logging and small Unreal helpers
def log(msg):
    LOG.append(msg)
    unreal.log('[IWO] ' + msg)


def warn(msg):
    LOG.append('WARNING: ' + msg)
    unreal.log_warning('[IWO] ' + msg)


def err(msg):
    LOG.append('ERROR: ' + msg)
    unreal.log_error('[IWO] ' + msg)


_missing = set()


def setp(obj, name, value, *other_names):
    """set_editor_property; `other_names` = names of the same setting in other engine versions. One warning per name."""
    last = None
    for n in (name,) + other_names:
        try:
            obj.set_editor_property(n, value)
            return True
        except Exception as e:  # noqa: BLE001
            last = e
    key = (type(obj).__name__, name)
    if key not in _missing:
        _missing.add(key)
        warn(f'setting {key[0]}.{name} is not available ({last}); left at its default')
    return False


def eal():
    return unreal.EditorAssetLibrary


def tools():
    return unreal.AssetToolsHelpers.get_asset_tools()


def load(path):
    return eal().load_asset(path) if eal().does_asset_exist(path) else None


def source_of(asset):
    """Checksum stored by an earlier run, '' if none."""
    try:
        return str(eal().get_metadata_tag(asset, SOURCE_TAG) or '')
    except Exception:  # noqa: BLE001
        return ''


def finish(asset, mark=None):
    if mark is not None:
        try:
            eal().set_metadata_tag(asset, SOURCE_TAG, mark)
        except Exception as e:  # noqa: BLE001
            warn(f'could not remember the source of {asset.get_name()}: {e}')
    eal().save_loaded_asset(asset, False)


def create(name, folder, cls, factory):
    """Load the asset or create it. -> (asset, created now)"""
    path = own(f'{folder}/{name}')
    a = load(path)
    if a is not None:
        return a, False
    a = tools().create_asset(name, folder, cls, factory)
    if a is None:
        raise RuntimeError(f'could not create {path}')
    return a, True


def import_file(src, folder, options=None, factory=None, name=None):
    """Import one file. -> list of object paths"""
    t = unreal.AssetImportTask()
    t.set_editor_property('filename', src)
    t.set_editor_property('destination_path', own(folder))
    if name:
        t.set_editor_property('destination_name', name)
    t.set_editor_property('replace_existing', True)      # only ever inside ROOT: own() above
    t.set_editor_property('automated', True)
    t.set_editor_property('save', False)
    if options is not None:
        t.set_editor_property('options', options)
    if factory is not None:
        t.set_editor_property('factory', factory)
    tools().import_asset_tasks([t])
    return [str(p) for p in (t.get_editor_property('imported_object_paths') or [])]


class classic_fbx:
    """`with classic_fbx():` - UE 5.5+ may import FBX through Interchange, which can ignore FbxImportUI. The classic
    importer is switched on for the time of the import and the old value is put back.
    CHECK: the console variable name is from memory. If it does not exist the import still runs, through whatever is the default."""
    CVAR = 'Interchange.FeatureFlags.Import.FBX'

    def __enter__(self):
        self.old = None
        if SWITCH_OFF_INTERCHANGE_FBX:
            try:
                self.old = unreal.SystemLibrary.get_console_variable_bool_value(self.CVAR)
                unreal.SystemLibrary.execute_console_command(None, f'{self.CVAR} 0')
            except Exception as e:  # noqa: BLE001
                warn(f'could not switch the FBX importer ({e}); going on with the default one')

    def __exit__(self, *_):
        if self.old:
            unreal.SystemLibrary.execute_console_command(None, f'{self.CVAR} 1')


# ============================================================================ materials
def mel():
    return unreal.MaterialEditingLibrary


def node(mat, cls, x, y, **props):
    e = mel().create_material_expression(mat, cls, x, y)
    for k, v in props.items():
        setp(e, k, v)
    return e


def tex_node(mat, name, tex, sampler, x, y):
    e = node(mat, unreal.MaterialExpressionTextureSampleParameter2D, x, y, parameter_name=name)
    if tex is not None:
        setp(e, 'texture', tex)
    setp(e, 'sampler_type', sampler)
    return e


def binary(mat, cls, a, a_out, b, b_out, x, y):
    m = node(mat, cls, x, y)
    mel().connect_material_expressions(a, a_out, m, 'A')
    mel().connect_material_expressions(b, b_out, m, 'B')
    return m


def master(name, build):
    """A master material is built once. Delete it in the Content Browser to have it built again."""
    mat, new = create(name, f'{ROOT}/Materials', unreal.Material, unreal.MaterialFactoryNew())
    if new:
        build(mat)
        mel().recompile_material(mat)
        finish(mat)
        log(f'material {name} built')
    return mat


def rig_master(tex):
    def build(mat):
        S, P = unreal.MaterialSamplerType, unreal.MaterialProperty
        bc = tex_node(mat, 'BaseColor', tex.get('BC'), S.SAMPLERTYPE_COLOR, -800, -300)
        n = tex_node(mat, 'Normal', tex.get('N'), S.SAMPLERTYPE_NORMAL, -800, 0)
        orm = tex_node(mat, 'ORM', tex.get('ORM'), S.SAMPLERTYPE_MASKS, -800, 300)
        em = tex_node(mat, 'Emissive', tex.get('E'), S.SAMPLERTYPE_COLOR, -800, 600)
        k = node(mat, unreal.MaterialExpressionScalarParameter, -500, 750, parameter_name='EmissiveStrength', default_value=8.0)
        mel().connect_material_property(bc, 'RGB', P.MP_BASE_COLOR)
        mel().connect_material_property(n, 'RGB', P.MP_NORMAL)
        mel().connect_material_property(orm, 'R', P.MP_AMBIENT_OCCLUSION)
        mel().connect_material_property(orm, 'G', P.MP_ROUGHNESS)
        mel().connect_material_property(orm, 'B', P.MP_METALLIC)
        mel().connect_material_property(binary(mat, unreal.MaterialExpressionMultiply, em, 'RGB', k, '', -250, 650), '', P.MP_EMISSIVE_COLOR)
    return master('M_IWO_Rig', build)


def decal_master(tex):
    def build(mat):
        setp(mat, 'blend_mode', unreal.BlendMode.BLEND_MASKED)
        P = unreal.MaterialProperty
        bc = tex_node(mat, 'BaseColor', tex, unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, -600, 0)
        r = node(mat, unreal.MaterialExpressionScalarParameter, -350, 250, parameter_name='Roughness', default_value=0.75)
        mel().connect_material_property(bc, 'RGB', P.MP_BASE_COLOR)
        mel().connect_material_property(bc, 'A', P.MP_OPACITY_MASK)
        mel().connect_material_property(r, '', P.MP_ROUGHNESS)
    return master('M_IWO_Decal', build)


def arena_master():
    """Vertex colour x BaseTint; glow = vertex colour x vertex alpha x EmissiveFromVertex."""
    def build(mat):
        P, MUL = unreal.MaterialProperty, unreal.MaterialExpressionMultiply
        vc = node(mat, unreal.MaterialExpressionVertexColor, -900, 0)
        tint = node(mat, unreal.MaterialExpressionVectorParameter, -900, -250, parameter_name='BaseTint', default_value=unreal.LinearColor(1, 1, 1, 1))
        rough = node(mat, unreal.MaterialExpressionScalarParameter, -500, 150, parameter_name='Roughness', default_value=0.8)
        metal = node(mat, unreal.MaterialExpressionScalarParameter, -500, 250, parameter_name='Metallic', default_value=0.0)
        glow = node(mat, unreal.MaterialExpressionScalarParameter, -500, 550, parameter_name='EmissiveFromVertex', default_value=0.0)
        mel().connect_material_property(binary(mat, MUL, vc, '', tint, '', -500, -100), '', P.MP_BASE_COLOR)
        mel().connect_material_property(rough, '', P.MP_ROUGHNESS)
        mel().connect_material_property(metal, '', P.MP_METALLIC)
        lit = binary(mat, MUL, vc, '', vc, 'A', -500, 400)
        mel().connect_material_property(binary(mat, MUL, lit, '', glow, '', -250, 450), '', P.MP_EMISSIVE_COLOR)
    return master('M_IWO_Arena', build)


def sky_master():
    """Unlit dome for the preview level: horizon -> mid -> zenith by view height. Colours are parameters."""
    def build(mat):
        P = unreal.MaterialProperty
        setp(mat, 'shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
        setp(mat, 'two_sided', True)
        setp(mat, 'is_sky', True)                                   # CHECK: the Sky Light capture should see the dome
        cam = node(mat, unreal.MaterialExpressionCameraVectorWS, -1300, 0)      # points from the pixel to the camera
        z = node(mat, unreal.MaterialExpressionComponentMask, -1100, 0, r=False, g=False, b=True, a=False)
        mel().connect_material_expressions(cam, '', z, '')

        def ramp(k, y):
            f = node(mat, unreal.MaterialExpressionConstant, -1100, y + 80, r=k)
            m = binary(mat, unreal.MaterialExpressionMultiply, z, '', f, '', -900, y)
            s = node(mat, unreal.MaterialExpressionSaturate, -750, y)
            mel().connect_material_expressions(m, '', s, '')
            return s

        def colour(name, y):
            return node(mat, unreal.MaterialExpressionVectorParameter, -750, y, parameter_name=name, default_value=unreal.LinearColor(0.1, 0.1, 0.1, 1))
        low = binary(mat, unreal.MaterialExpressionLinearInterpolate, colour('Horizon', -600), '', colour('Mid', -400), '', -400, -300)
        mel().connect_material_expressions(ramp(-5.0, 150), '', low, 'Alpha')
        top = binary(mat, unreal.MaterialExpressionLinearInterpolate, low, '', colour('Zenith', -200), '', -200, -200)
        mel().connect_material_expressions(ramp(-1.4, 350), '', top, 'Alpha')
        mel().connect_material_property(top, '', P.MP_EMISSIVE_COLOR)
    return master('M_IWO_Sky', build)


def instance(name, folder, parent, textures=None, scalars=None, vectors=None, always=False):
    """Material instance. Values are only written when it is created, so your own changes survive a second run."""
    mi, new = create(name, folder, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    if new or always:
        mel().set_material_instance_parent(mi, parent)
        for k, v in (textures or {}).items():
            if v is not None:
                mel().set_material_instance_texture_parameter_value(mi, k, v)
        for k, v in (scalars or {}).items():
            mel().set_material_instance_scalar_parameter_value(mi, k, v)
        for k, v in (vectors or {}).items():
            mel().set_material_instance_vector_parameter_value(mi, k, unreal.LinearColor(v[0], v[1], v[2], 1.0))
        mel().update_material_instance(mi)
        finish(mi)
    return mi


# ============================================================================ meshes
def fbx_options(combine, collision, vertex_colors, lightmap_uvs):
    ui = unreal.FbxImportUI()
    setp(ui, 'import_mesh', True)
    setp(ui, 'import_textures', False)
    setp(ui, 'import_materials', False)
    setp(ui, 'import_as_skeletal', False)
    setp(ui, 'import_animations', False)
    setp(ui, 'automated_import_should_detect_type', False)
    setp(ui, 'mesh_type_to_import', unreal.FBXImportType.FBXIT_STATIC_MESH)
    sm = ui.get_editor_property('static_mesh_import_data')
    setp(sm, 'combine_meshes', combine)
    setp(sm, 'auto_generate_collision', collision)
    setp(sm, 'generate_lightmap_u_vs', lightmap_uvs)
    setp(sm, 'normal_import_method', unreal.FBXNormalImportMethod.FBXNIM_IMPORT_NORMALS)
    setp(sm, 'normal_generation_method', unreal.FBXNormalGenerationMethod.MIKK_T_SPACE)
    setp(sm, 'transform_vertex_to_absolute', True)      # parts keep model-space vertices: data/models.json counts on it
    setp(sm, 'import_uniform_scale', SCALE[0])
    setp(sm, 'convert_scene', True)
    setp(sm, 'force_front_x_axis', False)
    setp(sm, 'convert_scene_unit', True)                # the files say "1 unit = 1 m"; without this everything is 1/100
    if vertex_colors:
        setp(sm, 'vertex_color_import_option', unreal.VertexColorImportOption.REPLACE)
    return ui


def meshes_in(folder):
    out = {}
    if not eal().does_directory_exist(folder):
        return out
    for p in eal().list_assets(folder, recursive=False, include_folder=False):
        a = eal().load_asset(str(p))
        if isinstance(a, unreal.StaticMesh):
            out[str(a.get_name())] = a
    return out


def import_fbx(src, folder, options, force, name=None):
    """-> {asset name: mesh}. Skips the import when every mesh in the folder came from this very file."""
    mark = checksum(src, 'v1')
    have = meshes_in(folder)
    if name:
        have = {k: v for k, v in have.items() if k == name}
    if have and not force and all(source_of(m) == mark for m in have.values()):
        log(f'{os.path.basename(src)}: unchanged, {len(have)} mesh(es) kept')
        return have, False
    with classic_fbx():
        paths = import_file(src, folder, options, name=name)
    got = {}
    for p in paths:
        a = eal().load_asset(p)
        if isinstance(a, unreal.StaticMesh):
            got[str(a.get_name())] = a
    if name and name not in got:
        extra = [k for k in got if k.endswith(name) or k.startswith(name)] or list(got)[:1]
        if extra and eal().rename_asset(f'{folder}/{extra[0]}', own(f'{folder}/{name}')):
            got = {name: eal().load_asset(f'{folder}/{name}')}
    if not got:
        err(f'nothing was imported from {os.path.basename(src)}')
    for m in got.values():
        finish(m, mark)
    log(f'{os.path.basename(src)}: {len(got)} mesh(es) -> {folder}')
    return got, True


def import_textures(folder, dest, prefix, force):
    out = {}
    for f in sorted(os.listdir(folder)):
        if not f.startswith(prefix) or not f.lower().endswith(('.png', '.jpg')):
            continue
        name, src = os.path.splitext(f)[0], os.path.join(folder, f)
        mark, tex = checksum(src, 'v1'), load(f'{dest}/{name}')
        if tex is None or force or source_of(tex) != mark:
            import_file(src, dest, name=name)
            tex = load(f'{dest}/{name}')
            if tex is None:
                err(f'texture {name} was not imported')
                continue
            srgb, comp = tex_kind(name)
            setp(tex, 'compression_settings', getattr(unreal.TextureCompressionSettings, comp))
            setp(tex, 'srgb', srgb)
            finish(tex, mark)
        out[name] = tex
    return out


def set_slots(mesh, pick):
    n, empty = 0, []
    for i, s in enumerate(mesh.get_editor_property('static_materials')):
        slot = str(s.get_editor_property('material_slot_name'))
        m = pick(slot)
        if m is None:
            empty.append(slot)
        else:
            mesh.set_material(i, m)
            n += 1
    return n, empty


def check_mesh(mesh, want, label):
    """Compare size and triangle count with data/models.json. -> True when right"""
    try:
        b = mesh.get_bounding_box()
        lo, hi = b.get_editor_property('min'), b.get_editor_property('max')
        why = compare_bounds([lo.x, lo.y, lo.z], [hi.x, hi.y, hi.z], want['min_cm'], want['max_cm'])
    except Exception as e:  # noqa: BLE001
        warn(f'{label}: size not checked ({e})')
        return True
    if why:
        err(f'{label}: {why}')
        return False
    try:
        t = mesh.get_num_triangles(0)
        if abs(t - want['tris']) > want['tris'] * 0.05 + 10:
            warn(f'{label}: {t} triangles, expected {want["tris"]}')
    except Exception:  # noqa: BLE001
        pass
    return True


def step_models(pack, force):
    models = json.load(open(os.path.join(pack, 'data', 'models.json'), encoding='utf-8'))
    good = 0
    for name, m in models.items():
        if not isinstance(m, dict) or 'fbx' not in m:
            continue
        try:
            sub = m['fbx'].split('/')[0]
            src_dir, dest = os.path.join(pack, 'assets', sub), f'{ROOT}/Models/{name}'
            tex = import_textures(src_dir, dest + '/Textures', f'T_{name}_', force)
            sets = sorted({k.split('_')[-2] for k in tex if k.split('_')[-2] in ('A', 'B')}) or ['']
            of = lambda s, kind: tex.get(f'T_{name}_{s}_{kind}' if s else f'T_{name}_{kind}')
            rig = rig_master({k: of(sets[0], k) for k in ('BC', 'N', 'ORM', 'E')})
            mats = {s: instance(f'MI_IWO_{name}{"_" + s if s else ""}', dest, rig, {'BaseColor': of(s, 'BC'), 'Normal': of(s, 'N'), 'ORM': of(s, 'ORM'), 'Emissive': of(s, 'E')},
                                {'EmissiveStrength': 8.0}) for s in sets}
            decal = tex.get(f'T_{name}_Decal_BC')
            if decal is not None:
                mats['decal'] = instance(f'MI_IWO_{name}_Decal', dest, decal_master(decal), {'BaseColor': decal})
            pick = lambda slot: mats.get(slot_set(slot, sets))
            whole, new = import_fbx(os.path.join(pack, 'assets', m['fbx']), dest, fbx_options(True, True, False, True), force, f'SM_{name}')
            if whole and SCALE[0] == 1.0 and good == 0:
                b = whole[f'SM_{name}'].get_bounding_box()
                why = compare_bounds([b.min.x, b.min.y, b.min.z], [b.max.x, b.max.y, b.max.z], m['min_cm'], m['max_cm'])
                if why.startswith('100 times'):
                    SCALE[0] = 100.0 if 'small' in why else 0.01
                    warn(f'SM_{name} came in {why}: importing again with scale {SCALE[0]}')
                    whole, new = import_fbx(os.path.join(pack, 'assets', m['fbx']), dest, fbx_options(True, True, False, True), True, f'SM_{name}')
            parts, new2 = import_fbx(os.path.join(pack, 'assets', m['fbx']), dest + '/Parts', fbx_options(False, False, False, True), force)
            debris, new3 = {}, False
            if m.get('debris_fbx'):
                debris, new3 = import_fbx(os.path.join(pack, 'assets', m['debris_fbx']), dest + '/Debris', fbx_options(False, True, False, True), force)
            slots = 0
            for fresh, group in ((new, whole), (new2, parts), (new3, debris)):
                for mesh in group.values() if fresh else ():
                    n, empty = set_slots(mesh, pick)
                    slots += n
                    if empty:
                        warn(f'{mesh.get_name()}: no material for slot(s) {empty}')
                    finish(mesh)
            ok = all(check_mesh(x, m, f'SM_{name}') for x in whole.values()) and bool(whole)
            wanted = [p for j in m['joints'].values() for p in j['meshes']]
            lost = [w for w in wanted if w not in match_names(list(parts), wanted, ('',))]
            if lost:
                warn(f'{name}: {len(lost)} of {len(wanted)} parts not found by name, e.g. {lost[:3]}')
            good += ok
            log(f'{name}: {"size correct" if ok else "SIZE WRONG"}, {len(parts)} parts, {len(tex)} textures, {len(mats)} materials')
        except Exception as e:  # noqa: BLE001
            err(f'model {name}: {e!r}')
    return good


ARENA_LOOK = {   # material -> (BaseTint linear rgb, roughness, metallic, glow from vertex colour)
    'concrete': ((0.25, 0.23, 0.20), 0.85, 0.0, 0.0), 'heap': ((0.08, 0.07, 0.06), 0.95, 0.0, 0.0), 'ground': ((0.20, 0.19, 0.17), 0.9, 0.0, 0.0),
    'steel': ((1, 1, 1), 0.55, 0.6, 0.0), 'corr': ((1, 1, 1), 0.6, 0.5, 0.0), 'trim': ((1, 1, 1), 0.6, 0.3, 0.0), 'decal': ((1, 1, 1), 0.8, 0.0, 0.0),
    'glow': ((1, 1, 1), 0.5, 0.0, 128.0), 'slag': ((1, 1, 1), 0.7, 0.0, 96.0), 'sea': ((0.012, 0.022, 0.025), 0.08, 0.0, 0.0),
    'belt': ((0.015, 0.015, 0.015), 0.9, 0.0, 0.0), 'far': ((0.16, 0.14, 0.12), 0.95, 0.0, 0.0),
}


def arena_meshes(layout):
    """({kit piece: mesh}, {structure: mesh}) of what is in the project now."""
    kit, one = meshes_in(f'{ROOT}/Arena/Kit'), meshes_in(f'{ROOT}/Arena/Structures')
    a, b = match_names(list(kit), list(layout['pieces'])), match_names(list(one), list(layout['uniques']), ('',))
    return {k: kit[v] for k, v in a.items()}, {k: one[v] for k, v in b.items()}


def step_arena(pack, force):
    folder = os.path.join(pack, 'assets', 'Arena')
    layout = json.load(open(os.path.join(folder, 'arena_layout.json'), encoding='utf-8'))
    want = json.load(open(os.path.join(pack, 'data', 'models.json'), encoding='utf-8'))
    # many arena pieces have no UVs (vertex colour only): no lightmap UVs; the exact shape is the collision
    _, new_kit = import_fbx(os.path.join(folder, layout['kit_fbx']), f'{ROOT}/Arena/Kit', fbx_options(False, False, True, False), force)
    _, new_one = import_fbx(os.path.join(folder, layout['unique_fbx']), f'{ROOT}/Arena/Structures', fbx_options(False, False, True, False), force)
    parent, mats = arena_master(), {}
    for m in layout['materials']:
        base = m[2:] if m.startswith('M_') else m
        tint, rough, metal, glow = ARENA_LOOK.get(base, ((0.2, 0.2, 0.2), 0.8, 0.0, 0.0))
        mats[base] = instance(f'MI_IWO_Arena_{base}', f'{ROOT}/Arena/Materials', parent, scalars={'Roughness': rough, 'Metallic': metal, 'EmissiveFromVertex': glow}, vectors={'BaseTint': tint})
    pieces, uniques = arena_meshes(layout)
    for got, need, what in ((pieces, layout['pieces'], 'kit pieces'), (uniques, layout['uniques'], 'structures')):
        lost = [n for n in need if n not in got]
        if lost:
            err(f'arena: {len(lost)} of {len(need)} {what} not found, e.g. {lost[:4]}')
    wrong = 0
    for fresh, group, table, key in ((new_kit, pieces, want['arena_kit'], 'K_'), (new_one, uniques, want['arena_structures'], '')):
        for name, mesh in group.items():
            if fresh:
                _, empty = set_slots(mesh, lambda slot: mats.get(slot[2:] if slot.startswith('M_') else slot) or mats.get(slot.split('_')[-1]))
                if empty:
                    warn(f'{name}: no material for slot(s) {empty}')
                try:
                    mesh.get_editor_property('body_setup').set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
                except Exception as e:  # noqa: BLE001
                    warn(f'{name}: collision not set ({e})')
                finish(mesh)
            w = table.get(key + name)
            if w and wrong < 5 and not check_mesh(mesh, w, f'arena {name}'):
                wrong += 1
    log(f'arena: {len(pieces)}/{len(layout["pieces"])} kit pieces, {len(uniques)}/{len(layout["uniques"])} structures, {wrong} size errors')


# ============================================================================ audio
BUS = {'SC_IWO_Music': 'music', 'SC_IWO_Voice': 'voice', 'SC_IWO_UI': 'ui', 'SC_IWO_Ambience': 'amb', 'SC_IWO_Stinger': 'stinger', 'SC_IWO_Impact': 'impact', 'SC_IWO_SFX': 'sfx'}


def sound_settings(pack, jobs):
    """Sound classes with the game's bus volumes, and one attenuation per full-volume radius."""
    folder, classes, falloff = f'{ROOT}/Audio/Settings', {}, {}
    bus_volume = json.load(open(os.path.join(pack, 'data', 'sounds.json'), encoding='utf-8'))['bus_volume']
    for name, bus in BUS.items():
        try:
            c, new = create(name, folder, unreal.SoundClass, unreal.SoundClassFactory())
            if new:
                p = c.get_editor_property('properties')
                setp(p, 'volume', float(bus_volume.get(bus, 1.0)))
                c.set_editor_property('properties', p)
                finish(c)
            classes[name] = c
        except Exception as e:  # noqa: BLE001
            warn(f'sound class {name}: {e}')
    for r in sorted({j['radius_cm'] for j in jobs if j['radius_cm'] > 0}):
        name = f'SA_IWO_{int(r / 100)}m'
        try:
            a, new = create(name, folder, unreal.SoundAttenuation, unreal.SoundAttenuationFactory())
            if new:
                s = a.get_editor_property('attenuation')
                setp(s, 'attenuation_shape_extents', unreal.Vector(r, 0.0, 0.0))
                far = max(60000.0, r * 20.0)
                setp(s, 'falloff_distance', far)
                setp(s, 'distance_algorithm', unreal.AttenuationDistanceModel.NATURAL_SOUND)   # nearest to the game's R / distance
                setp(s, 'd_b_attenuation_at_max', falloff_db(r, far))
                a.set_editor_property('attenuation', s)
                finish(a)
            falloff[r] = a
        except Exception as e:  # noqa: BLE001
            warn(f'attenuation {name}: {e}')
    return classes, falloff


def step_audio(pack, force):
    jobs = sound_jobs(os.path.join(pack, 'data'), os.path.join(pack, 'audio'))
    there = [j for j in jobs if os.path.isfile(j['file'])]
    missing = [j['name'] for j in jobs if not os.path.isfile(j['file'])]
    if missing:
        warn(f'{len(missing)} of {len(jobs)} sound files are not on the disk (is an IronwakeOverhaul_Audio_*.zip not extracted yet?), e.g. {missing[:4]}')
    if not there:
        return
    classes, falloff = sound_settings(pack, there)
    done = kept = 0
    with unreal.ScopedSlowTask(len(there), 'IRONWAKE: sounds') as task:
        task.make_dialog(True)
        for j in there:
            if task.should_cancel():
                warn('sound import cancelled')
                break
            task.enter_progress_frame(1, j['name'])
            try:
                folder = f'{ROOT}/Audio/{j["folder"]}'
                mark, w = checksum(j['file'], f'v1{j["loop"]}{j["volume"]}{j["bus"]}{j["radius_cm"]}'), load(f'{folder}/{j["name"]}')
                if w is not None and not force and source_of(w) == mark:
                    kept += 1
                    continue
                import_file(j['file'], folder, name=j['name'])
                w = load(f'{folder}/{j["name"]}')
                if w is None:
                    err(f'sound {j["name"]} was not imported')
                    continue
                setp(w, 'looping', j['loop'])
                if VOLUME_ON_WAVE:
                    setp(w, 'volume', j['volume'])
                if classes.get(bus_class(j['bus'])) is not None:
                    setp(w, 'sound_class_object', classes[bus_class(j['bus'])])
                if falloff.get(j['radius_cm']) is not None:
                    setp(w, 'attenuation_settings', falloff[j['radius_cm']])
                if j['text']:
                    try:
                        cue = unreal.SubtitleCue()
                        cue.set_editor_property('text', unreal.Text(j['text']))
                        cue.set_editor_property('time', 0.0)
                        w.set_editor_property('subtitles', [cue])
                    except Exception as e:  # noqa: BLE001
                        setp(w, 'comment', j['text'])
                        if ('SubtitleCue', '') not in _missing:
                            _missing.add(('SubtitleCue', ''))
                            warn(f'subtitles not written ({e}); the text is in data/DT_RadioLines.csv')
                finish(w, mark)
                done += 1
            except Exception as e:  # noqa: BLE001
                err(f'sound {j["name"]}: {e!r}')
    log(f'audio: {done} imported, {kept} unchanged, {len(missing)} missing, {sum(j["loop"] for j in there)} of them loops')
    try:                                                             # length check on one music pair
        a, b = (load(f'{ROOT}/Audio/Music/S_MUS_act1_{k}') for k in ('Full', 'Calm'))
        if a is not None and b is not None:
            da, db = a.get_editor_property('duration'), b.get_editor_property('duration')
            (log if abs(da - db) < 1e-3 else err)(f'act 1 music: full {da:.4f} s, calm {db:.4f} s (must be equal)')
    except Exception as e:  # noqa: BLE001
        warn(f'music length not checked ({e})')


# ============================================================================ data tables
def step_data(pack, force):
    """DataTables need a row structure, and Python cannot create one. They are made only when the project was built
    with cpp_optional/IronwakeOverhaulRows.h. Otherwise the CSV / JSON files on disk are the data source."""
    folder, made, no_struct = os.path.join(pack, 'data'), 0, []
    for f in sorted(os.listdir(folder)):
        if not (f.startswith('DT_') and f.endswith('.csv')):
            continue
        short, src = f[3:-4], os.path.join(folder, f)
        row = getattr(unreal, f'IWO{short}Row', None)                # C++ struct FIWO<short>Row as Python sees it
        if row is None:
            no_struct.append(short)
            continue
        try:
            struct = row.static_struct()
            name, dest, mark = f'DT_IWO_{short}', f'{ROOT}/Data', checksum(src, 'v1')
            table = load(f'{dest}/{name}')
            if table is not None and not force and source_of(table) == mark:
                continue
            if table is None:
                fac = unreal.DataTableFactory()
                fac.set_editor_property('struct', struct)
                table, _ = create(name, dest, unreal.DataTable, fac)
            if not unreal.DataTableFunctionLibrary.fill_data_table_from_csv_file(table, src, struct):
                err(f'{name}: the table could not be filled')
                continue
            finish(table, mark)
            made += 1
        except Exception as e:  # noqa: BLE001
            err(f'data table {short}: {e!r}')
    if no_struct:
        log(f'data tables: no row structure for {", ".join(no_struct)}. This is normal without the optional C++ file; '
            'the values are in IronwakeOverhaul/data/*.csv and *.json')
    log(f'data tables: {made} filled')


# ============================================================================ moods
def step_moods(pack, force):
    """The sky material and one instance per mood. Light, fog and exposure are set by make_preview_level.py."""
    moods = json.load(open(os.path.join(pack, 'data', 'moods.json'), encoding='utf-8'))['moods']
    parent = sky_master()
    for name, m in moods.items():
        s = m['unreal']['sky_dome']
        instance(f'MI_IWO_Sky_{name}', f'{ROOT}/Materials', parent, vectors={'Horizon': s['horizon'], 'Mid': s['mid'], 'Zenith': s['zenith']})
    log(f'moods: {len(moods)} sky materials ({", ".join(moods)})')


# ============================================================================ main
def main(argv=None):
    steps, force, unknown = parse_args(sys.argv[1:] if argv is None else argv)
    if unknown:
        err(f'unknown word(s) {unknown}. Use: {" ".join(STEPS)} force')
        return 1
    pack = pack_dir()
    if pack is None:
        err('the folder IronwakeOverhaul with data/models.json was not found. Put it in the project folder (next to the .uproject file).')
        return 1
    log(f'pack folder: {pack}; engine {unreal.SystemLibrary.get_engine_version()}; steps: {", ".join(steps)}{" (force)" if force else ""}')
    for s in steps:
        try:
            globals()['step_' + s](pack, force)
        except Exception as e:  # noqa: BLE001
            err(f'step {s} stopped: {e!r}')
    errors, warnings = (sum(m.startswith(k) for m in LOG) for k in ('ERROR', 'WARNING'))
    log(f'DONE: {errors} error(s), {warnings} warning(s). Nothing outside {ROOT} was touched.')
    try:
        with open(os.path.join(pack, 'import_report.txt'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(LOG) + '\n')
    except OSError as e:
        warn(f'report not written: {e}')
    return 1 if errors else 0


if __name__ == '__main__' and unreal is not None:
    main()
