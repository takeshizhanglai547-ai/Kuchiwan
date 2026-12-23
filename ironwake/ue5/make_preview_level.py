"""
IRONWAKE OVERHAUL -> Unreal Engine 5: build a separate PREVIEW level with the arena and one of the four moods.

!!! UNVERIFIED IN UNREAL !!!  See import_overhaul.py (what was and was not checked). Run that script first.

It creates or updates exactly one level, /Game/IronwakeOverhaul/Maps/L_Overhaul_Preview, and refuses to start when
  * something in the editor is not saved yet (opening another level could lose it),
  * the game is running in the editor.
It never adds to, changes or deletes from any other level.

HOW TO RUN (Output Log, box switched to "Cmd"):
    py "<project folder>/IronwakeOverhaul/make_preview_level.py"                arena + mood of act 1 (dusk)
    py "<project folder>/IronwakeOverhaul/make_preview_level.py" storm          arena + that mood
    py "<project folder>/IronwakeOverhaul/make_preview_level.py" mood night     only change the mood of the preview level
Moods: dusk (act 1), storm (act 2), night (act 3), furnace (act 4).
"""
import json
import os
import sys

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:
    HERE = ''
if HERE and HERE not in sys.path:
    sys.path.insert(0, HERE)
import importlib  # noqa: E402

import import_overhaul as iwo  # noqa: E402

iwo = importlib.reload(iwo)       # the editor keeps modules between runs: always use the file on disk
unreal = iwo.unreal
log, warn, err, setp = iwo.log, iwo.warn, iwo.err, iwo.setp

LEVEL = f'{iwo.ROOT}/Maps/L_Overhaul_Preview'
TAG = 'IWO_PREVIEW'
MOODS = ('dusk', 'storm', 'night', 'furnace')
DOME_RADIUS_CM = 700000.0       # the sea reaches 290000 cm


# ---------------------------------------------------------------------------- plain functions
def parse(argv):
    """-> (mood, only the mood?, unknown words)"""
    words = [a.strip().lower() for a in argv if a.strip()]
    bad = [w for w in words if w not in MOODS and w != 'mood']
    return next((w for w in words if w in MOODS), 'dusk'), 'mood' in words, bad


def player_start_yaw(marker_yaw_deg):
    """A marker looks along its local +Y, a PlayerStart along its local +X."""
    y = (marker_yaw_deg + 90.0) % 360.0
    return y - 360.0 if y > 180.0 else y


# ---------------------------------------------------------------------------- level
def actors():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def current_level():
    w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    return str(w.get_path_name()).split('.')[0] if w else ''


def open_preview():
    """Open (or create) the preview level. False when it is not safe."""
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if les.is_in_play_in_editor():
        err('the game is running in the editor. Press Esc to stop it, then run this again.')
        return False
    if current_level() == LEVEL:
        return True
    L = unreal.EditorLoadingAndSavingUtils
    dirty = [str(p.get_name()) for p in list(L.get_dirty_map_packages()) + list(L.get_dirty_content_packages())]
    dirty = [d for d in dirty if not d.startswith('/Temp/')]
    if dirty:
        err(f'not saved yet: {dirty[:5]}. Choose File > Save All, then run this again. Nothing was changed.')
        return False
    ok = les.load_level(LEVEL) if iwo.eal().does_asset_exist(LEVEL) else les.new_level(iwo.own(LEVEL))
    if not ok or current_level() != LEVEL:
        err(f'could not open {LEVEL} (open level: {current_level()}). Nothing was changed.')
        return False
    return True


def mine(kind=None):
    want = f'{TAG}_{kind}' if kind else TAG
    return [a for a in actors().get_all_level_actors() if want in [str(t) for t in a.get_editor_property('tags')]]


def spawn(what, loc, rot, label, folder, kind, scale=None):
    if current_level() != LEVEL:
        raise RuntimeError('the preview level is no longer open')
    f = actors().spawn_actor_from_class if isinstance(what, type) else actors().spawn_actor_from_object
    a = f(what, loc, rot)
    if a is None:
        raise RuntimeError(f'could not place {label}')
    if scale is not None:
        a.set_actor_scale3d(scale)
    a.set_actor_label(label)
    a.set_folder_path(folder)
    a.set_editor_property('tags', [unreal.Name(TAG), unreal.Name(f'{TAG}_{kind}')])
    return a


def xform(t):
    q = t['quat']
    return unreal.Vector(*t['loc']), unreal.Quat(q[0], q[1], q[2], q[3]).rotator(), unreal.Vector(*t['scale'])


def rotator(roll=0.0, pitch=0.0, yaw=0.0):
    return unreal.Rotator(roll=roll, pitch=pitch, yaw=yaw)


def build_arena(pack):
    layout = json.load(open(os.path.join(pack, 'assets', 'Arena', 'arena_layout.json'), encoding='utf-8'))
    pieces, uniques = iwo.arena_meshes(layout)
    if not pieces or not uniques:
        err('the arena is not imported yet: run import_overhaul.py first')
        return False
    old = mine('arena')
    for a in old:
        actors().destroy_actor(a)
    zero, one, n = unreal.Vector(0, 0, 0), unreal.Vector(1, 1, 1), 0
    with unreal.ScopedSlowTask(len(layout['instances']) + len(uniques), 'IRONWAKE: preview level') as task:
        task.make_dialog(True)
        for u, m in uniques.items():
            task.enter_progress_frame(1)
            spawn(m, zero, rotator(), f'Arena_{u}', 'IWO/Arena/Structures', 'arena', one)
        for i, inst in enumerate(layout['instances']):
            if task.should_cancel():
                warn('cancelled: the arena is incomplete')
                break
            task.enter_progress_frame(1)
            if inst['piece'] in pieces:
                loc, rot, scale = xform(inst)
                spawn(pieces[inst['piece']], loc, rot, f'{inst["piece"]}_{i}', f'IWO/Arena/Kit/{inst["piece"]}', 'arena', scale)
                n += 1
    for mk in layout['markers'] + layout['fx']:
        loc, rot, _ = xform(mk)
        spawn(unreal.TargetPoint, loc, rot, mk['name'], 'IWO/Markers' if mk['name'][:3] != 'FX_' else 'IWO/Effect markers', 'arena')
    p = next(m for m in layout['markers'] if m['name'] == 'SPAWN_player')
    loc, rot, _ = xform(p)
    spawn(unreal.PlayerStart, loc + unreal.Vector(0, 0, 120), rotator(yaw=player_start_yaw(rot.yaw)), 'PlayerStart_Pier7', 'IWO/Markers', 'arena')
    models = json.load(open(os.path.join(pack, 'data', 'models.json'), encoding='utf-8'))
    x = -4500.0
    for name, m in models.items():                                   # the models in a row, 40 m ahead of the start
        mesh = iwo.load(f'{iwo.ROOT}/Models/{name}/SM_{name}') if isinstance(m, dict) and 'fbx' in m else None
        if mesh is not None:
            spawn(mesh, loc + unreal.Vector(x, 4000, 600 if name == 'enemy_drone' else 0), rotator(yaw=180.0), f'Show_{name}', 'IWO/Models', 'arena')
            x += 1800.0
    log(f'preview level: {n} kit pieces, {len(uniques)} structures, {len(layout["markers"])} markers, {len(layout["fx"])} effect markers')
    return True


# ---------------------------------------------------------------------------- mood
def comp(actor, cls):
    return actor.get_component_by_class(cls)


def linear(c):
    return unreal.LinearColor(c[0], c[1], c[2], 1.0)


def apply_mood(pack, name):
    """Replace the preview level's sun, sky, fog and exposure by those of a mood."""
    u = json.load(open(os.path.join(pack, 'data', 'moods.json'), encoding='utf-8'))['moods'][name]['unreal']
    for a in mine('mood'):
        actors().destroy_actor(a)
    zero, folder = unreal.Vector(0, 0, 0), 'IWO/Mood'
    s = u['sun']
    sun = spawn(unreal.DirectionalLight, unreal.Vector(0, 0, 20000), rotator(**s['rotation_deg']), f'Sun_{name}', folder, 'mood')
    c = comp(sun, unreal.DirectionalLightComponent)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    c.set_intensity(s['intensity_lux'])                              # lux
    c.set_light_color(linear(s['color_linear']))
    setp(c, 'atmosphere_sun_light', False)

    dome_mesh = iwo.eal().load_asset('/Engine/BasicShapes/Sphere')    # radius 50 cm; only read, never changed
    k = DOME_RADIUS_CM / 50.0
    dome = spawn(dome_mesh, zero, rotator(), f'Sky_{name}', folder, 'mood', unreal.Vector(k, k, k))
    dc = comp(dome, unreal.StaticMeshComponent)
    sky = iwo.load(f'{iwo.ROOT}/Materials/MI_IWO_Sky_{name}')
    if sky is not None:
        dc.set_material(0, sky)
    dc.set_collision_enabled(unreal.CollisionEnabled.NO_COLLISION)
    dc.set_cast_shadow(False)

    light = spawn(unreal.SkyLight, unreal.Vector(0, 0, 5000), rotator(), f'SkyLight_{name}', folder, 'mood')
    lc = comp(light, unreal.SkyLightComponent)
    lc.set_mobility(unreal.ComponentMobility.MOVABLE)
    setp(lc, 'real_time_capture', u['sky_light']['real_time_capture'])
    setp(lc, 'lower_hemisphere_is_black', True)                      # True = use lower_hemisphere_color below the horizon
    setp(lc, 'lower_hemisphere_color', linear(u['sky_light']['lower_hemisphere_linear']))
    lc.set_intensity(u['sky_light']['intensity_scale'])

    f = u['height_fog']
    fog = spawn(unreal.ExponentialHeightFog, unreal.Vector(0, 0, f['actor_z_cm']), rotator(), f'Fog_{name}', folder, 'mood')
    fc = comp(fog, unreal.ExponentialHeightFogComponent)
    setp(fc, 'fog_density', f['fog_density'])
    setp(fc, 'fog_height_falloff', f['fog_height_falloff'])
    try:
        d = unreal.ExponentialHeightFogData()
        d.set_editor_property('fog_density', f['second_fog_density'])
        d.set_editor_property('fog_height_falloff', f['second_fog_height_falloff'])
        d.set_editor_property('fog_height_offset', f['second_fog_height_offset_cm'])
        fc.set_editor_property('second_fog_data', d)
    except Exception as e:  # noqa: BLE001
        warn(f'second fog layer not set ({e})')
    setp(fc, 'fog_max_opacity', f['fog_max_opacity'])
    setp(fc, 'start_distance', f['start_distance_cm'])
    setp(fc, 'fog_cutoff_distance', DOME_RADIUS_CM * 0.8)            # keep the fog off the sky dome
    setp(fc, 'fog_inscattering_luminance', linear(f['inscattering_far_linear']), 'fog_inscattering_color')
    setp(fc, 'directional_inscattering_luminance', linear([v * f['directional_inscattering_intensity'] for v in f['directional_inscattering_linear']]), 'directional_inscattering_color')
    setp(fc, 'directional_inscattering_exponent', f['directional_inscattering_exponent'])
    setp(fc, 'directional_inscattering_start_distance', f['directional_inscattering_start_cm'])

    pp = spawn(unreal.PostProcessVolume, zero, rotator(), f'Look_{name}', folder, 'mood')
    setp(pp, 'unbound', True)
    st = pp.get_editor_property('settings')
    ev = u['exposure']['fixed_ev100']
    for key, v in (('auto_exposure_method', unreal.AutoExposureMethod.AEM_HISTOGRAM), ('auto_exposure_min_brightness', ev), ('auto_exposure_max_brightness', ev),
                   ('auto_exposure_bias', 0.0), ('vignette_intensity', u['grade']['vignette']), ('bloom_intensity', max(0.3, u['bloom']['intensity']))):
        if setp(st, key, v):                                         # EV100: valid with Extend Default Luminance Range on
            setp(st, 'override_' + key, True)
    pp.set_editor_property('settings', st)
    log(f'mood {name} (act {["dusk", "storm", "night", "furnace"].index(name) + 1}): sun {s["intensity_lux"]} lux, fog {f["fog_density"]}, exposure EV100 {ev}')


def main(argv=None):
    mood, only, bad = parse(sys.argv[1:] if argv is None else argv)
    if bad:
        err(f'unknown word(s) {bad}. Use one of {MOODS}, or "mood" and one of them.')
        return 1
    pack = iwo.pack_dir()
    if pack is None:
        err('folder IronwakeOverhaul not found')
        return 1
    if not open_preview():
        return 1
    try:
        if not only and not build_arena(pack):
            return 1
        apply_mood(pack, mood)
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    except Exception as e:  # noqa: BLE001
        err(f'stopped: {e!r}')
        return 1
    log(f'DONE: {LEVEL} is open and saved. Press Play to walk through it.')
    return 0


if __name__ == '__main__' and unreal is not None:
    main()
