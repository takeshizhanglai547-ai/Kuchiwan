"""tools/ue5_build_pack.py - ONE command that makes the whole Unreal hand-off.

    <python with numpy, soundfile> tools/ue5_build_pack.py              data + tests + audio + zips   (about 1.5 minutes)
    ... --skip-audio      zips of the base pack only
    ... --assets          first rebuild ue5/assets from fresh Blender exports in assets/ue5 (needs pillow; see below)

Output (gitignored): assets/ue5/pack/
    IronwakeOverhaul_Base.zip            scripts, documents, data, models, textures, arena
    IronwakeOverhaul_Audio_<n>_*.zip     16-bit WAV: 1 = effects, voice, menus and stingers; the others = act music
    PACK.json                            sizes, SHA-256, number of files
Every zip is below LIMIT and extracts to the same top folder IronwakeOverhaul/, so they can be extracted one after
the other in the project folder. Exit code 1 when any step or check fails; old zips are removed first, so a zip in
the folder is always from a complete run.

Run it again after ANY change of audio, of game numbers, or of ue5/. After a change of a MODEL or the ARENA:
    <python with bpy> tools/ue5_export_arena.py          (arena only)
    <python with bpy> tools/ue5_build_pack.py --assets   (also refreshes and checks ue5/assets and data/models.json)
"""
import hashlib
import json
import os
import subprocess
import sys
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(ROOT, 'assets', 'ue5', 'pack')
AUDIO = os.path.join(OUT, 'IronwakeOverhaul', 'audio')
TOP = 'IronwakeOverhaul'
LIMIT = 95_000_000
BASE = ['README_JA.md', 'PROMPTS_JA.md', 'GAME_SPEC.md', 'CLAUDE.md', 'import_overhaul.py', 'make_preview_level.py', 'data', 'assets', 'cpp_optional']
# cue -> zip; everything that is not a cue here (effects, voice, menu music, stingers) goes to number 1
MUSIC = {2: ('Music_Act1_Act4', ('act1', 'act4')), 3: ('Music_Act2', ('act2',)), 4: ('Music_Act3_BossPhase2', ('act3', 'boss2'))}


def run(label, *cmd):
    print(f'== {label}', flush=True)
    if subprocess.run(cmd, cwd=ROOT).returncode:
        print(f'UE5 PACK FAILED at: {label}')
        sys.exit(1)


def walk(rel):
    p = os.path.join(ROOT, 'ue5', rel)
    if os.path.isfile(p):
        yield p, rel
        return
    for d, dirs, names in os.walk(p):
        dirs[:] = sorted(x for x in dirs if x != '__pycache__')
        for n in sorted(names):
            f = os.path.join(d, n)
            yield f, os.path.relpath(f, os.path.join(ROOT, 'ue5'))


def make_zip(name, files):
    """files: [(disk path, path below TOP)]. Fixed dates: the same input gives the same zip."""
    path = os.path.join(OUT, name)
    with zipfile.ZipFile(path + '.part', 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for src, rel in files:
            info = zipfile.ZipInfo(f'{TOP}/{rel}'.replace(os.sep, '/'), (2026, 1, 1, 0, 0, 0))
            info.compress_type, info.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
            assert info.filename.isascii(), info.filename
            with open(src, 'rb') as f:
                z.writestr(info, f.read())
    with zipfile.ZipFile(path + '.part') as z:
        assert z.testzip() is None and len(z.namelist()) == len(files)
    os.replace(path + '.part', path)
    size = os.path.getsize(path)
    print(f'[ue5-pack] {name} {size / 1e6:.1f} MB, {len(files)} files')
    return {'file': name, 'bytes': size, 'files': len(files), 'sha256': hashlib.sha256(open(path, 'rb').read()).hexdigest()}


def main():
    py = sys.executable
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(('.zip', '.part')) or f == 'PACK.json':
            os.remove(os.path.join(OUT, f))
    if '--assets' in sys.argv:
        run('package models, textures, arena', py, 'tools/ue5_package.py')
        run('re-import the FBX files and compare', py, 'tools/ue5_check_fbx.py', '--dir', 'ue5/assets', '--write')
    run('game data', 'node', 'tools/ue5_export_data.mjs')
    run('test of the import scripts', py, 'tools/ue5_test_import.py')
    zips = [make_zip('IronwakeOverhaul_Base.zip', [x for b in BASE for x in walk(b)])]
    if '--skip-audio' not in sys.argv:
        run('audio to 16-bit WAV', py, 'tools/ue5_export_audio.py')
        known = json.load(open(os.path.join(AUDIO, 'audio_manifest.json')))['files']
        rest, groups = set(known), {}
        for n, (label, cues) in MUSIC.items():
            groups[n] = (label, sorted(f for f in known if f.startswith('music/') and f.split('_')[2] in cues))
            rest -= set(groups[n][1])
        groups[1] = ('Effects_Voice_Menus', sorted(rest))
        for n in sorted(groups):
            label, files = groups[n]
            zips.append(make_zip(f'IronwakeOverhaul_Audio_{n}_{label}.zip', [(os.path.join(AUDIO, f), 'audio/' + f) for f in files]))
        if sum(z['files'] for z in zips[1:]) != len(known):
            print('UE5 PACK FAILED: a sound is missing from the zips')
            sys.exit(1)
    big = [z['file'] for z in zips if z['bytes'] >= LIMIT]
    json.dump({'limit_bytes': LIMIT, 'extract_to': 'the folder that holds the .uproject file', 'zips': zips}, open(os.path.join(OUT, 'PACK.json'), 'w'), indent=1)
    print(f'UE5 PACK FAILED: over {LIMIT / 1e6:.0f} MB: {big}' if big else f'UE5 PACK PASSED  {sum(z["bytes"] for z in zips) / 1e6:.0f} MB in {len(zips)} zips -> {OUT}')
    sys.exit(1 if big else 0)


main()
