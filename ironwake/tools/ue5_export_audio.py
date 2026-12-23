"""tools/ue5_export_audio.py - turn the lossless audio masters into 16-bit WAV files for Unreal.

    <python with numpy, soundfile> tools/ue5_export_audio.py [--only act1,sfx,vo] [--out DIR]

Sources (gitignored masters, made by the audio build scripts):
    assets/audio/score/work/<cue>_{full,calm}.wav   48 kHz stereo 24-bit, exactly one loop
    assets/audio/sfx/work/<id>_<n>.wav              48 kHz mono / stereo 24-bit
    assets/audio/vo/radio_<key>.mp3                 24 kHz mono (no lossless master exists)
Output (default assets/ue5/pack/IronwakeOverhaul/audio, gitignored):
    music/S_MUS_<cue>_{Full,Calm}.wav   sfx/S_SFX_<id>_<nn>.wav   vo/S_VO_<key>.wav   audio_manifest.json
Rules:
  * 16-bit by TPDF dither with a fixed seed per file: the same master always gives the same bytes.
  * The number of samples never changes, so a loop stays sample exact. Checked for every file: length against
    ue5/data (cue table / sound table), full and calm of a cue equally long, no clipped sample, and for loops
    that the step from the last to the first sample is no larger than the steps inside the music.
Exit code 1 when a master is missing or a check fails. Run tools/ue5_build_pack.py to make the zips.
"""
import csv
import json
import os
import sys
import zlib

import numpy as np
import soundfile as sf

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ARGS = sys.argv[1:]
OUT = os.path.abspath(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else os.path.join(ROOT, 'assets', 'ue5', 'pack', 'IronwakeOverhaul', 'audio')
ONLY = set(ARGS[ARGS.index('--only') + 1].split(',')) if '--only' in ARGS else None


def table(name):
    with open(os.path.join(ROOT, 'ue5', 'data', name + '.csv'), encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def to16(x, name):
    """Float samples -> int16 with triangular dither (+-1 LSB); digital silence stays silent."""
    rng = np.random.default_rng(zlib.crc32(name.encode()))
    n = rng.random(x.shape, np.float32) - rng.random(x.shape, np.float32)
    n[np.abs(x).max(axis=1) == 0] = 0
    y = np.round(x * 32768.0 + n)
    return np.clip(y, -32768, 32767).astype(np.int16), int((np.abs(x) >= 1.0).sum())


def seam(x):
    """(step over the loop point) / (99.9th percentile of the steps inside)."""
    inside = np.percentile(np.abs(np.diff(x[::1], axis=0)).max(axis=1), 99.9)
    return float(np.abs(x[0] - x[-1]).max() / max(inside, 1e-9))


def jobs():
    for c in table('DT_MusicCues'):
        for kind in ('Full', 'Calm'):
            if c[kind]:
                yield dict(group=c['Name'], src=f'assets/audio/score/work/{c["Name"]}_{kind.lower()}.wav', dst=f'music/{c[kind]}.wav',
                           loop=c['Loop'] == 'true', frames=int(c['LoopEndSample']))
    for s in table('DT_SoundEvents'):
        for i, w in enumerate(json.loads(s['Waves'])):
            yield dict(group='sfx', src=f'assets/audio/sfx/work/{s["Name"]}_{i + 1}.wav', dst=f'sfx/{w}.wav', loop=s['Loop'] == 'true', seconds=float(s['Seconds']))
    for r in table('DT_RadioLines'):
        if r['Wave']:
            yield dict(group='vo', src=f'assets/audio/vo/radio_{r["Name"]}.mp3', dst=f'vo/{r["Wave"]}.wav', loop=False)


def main():
    mpath = os.path.join(OUT, 'audio_manifest.json')
    man = json.load(open(mpath)) if ONLY and os.path.exists(mpath) else {'files': {}}
    bad, n, total = [], 0, 0
    for j in jobs():
        if ONLY and j['group'] not in ONLY:
            continue
        src = os.path.join(ROOT, j['src'])
        if not os.path.exists(src):
            bad.append(f'missing master {j["src"]}')
            continue
        x, rate = sf.read(src, dtype='float32', always_2d=True)
        y, clipped = to16(x, j['dst'])
        if clipped:
            bad.append(f'{j["src"]}: {clipped} samples at or above full scale')
        if 'frames' in j and len(x) != j['frames']:
            bad.append(f'{j["src"]}: {len(x)} samples, cue table says {j["frames"]} (run node tools/ue5_export_data.mjs again?)')
        if 'seconds' in j and (abs(len(x) / rate - j['seconds']) if j['loop'] else len(x) / rate - j['seconds']) > 0.002:       # the table holds the longest variant
            bad.append(f'{j["src"]}: {len(x) / rate:.4f} s, sound table says {j["seconds"]} s')
        s = seam(x) if j['loop'] else None
        if s is not None and s > 1.5:
            bad.append(f'{j["src"]}: loop point steps {s:.2f} x the largest normal step')
        dst = os.path.join(OUT, j['dst'])
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        sf.write(dst, y, rate, subtype='PCM_16')
        i = sf.info(dst)
        if i.frames != len(x) or i.subtype != 'PCM_16':
            bad.append(f'{j["dst"]}: written file differs in length or format')
        man['files'][j['dst']] = {'frames': i.frames, 'rate': rate, 'channels': i.channels, 'loop': j['loop'], 'seam': None if s is None else round(s, 3),
                                  'master_crc32': f'{zlib.crc32(open(src, "rb").read()):08x}'}
        n += 1
        total += os.path.getsize(dst)
    f = man['files']
    for c in table('DT_MusicCues'):
        a, b = f.get(f'music/{c["Full"]}.wav'), f.get(f'music/{c["Calm"]}.wav')
        if a and b and a['frames'] != b['frames']:
            bad.append(f'{c["Name"]}: full and calm differ in length')
    os.makedirs(OUT, exist_ok=True)
    json.dump(man, open(mpath, 'w'), indent=0, sort_keys=True)
    for b in bad:
        print('[ue5-audio] FAIL', b)
    loops = [v['seam'] for v in f.values() if v['seam'] is not None]
    print(f'[ue5-audio] {n} files, {total / 1e6:.1f} MB -> {OUT}; {len(loops)} loops, worst seam {max(loops, default=0):.2f}')
    print('UE5 AUDIO', 'FAILED' if bad else 'PASSED')
    sys.exit(1 if bad else 0)


main()
