#!/usr/bin/env python3
"""assets/audio/sfx/build_sfx.py - render every IRONWAKE sound effect (owner: audio designer).

    python assets/audio/sfx/build_sfx.py [id ...] [--qc DIR] [--no-encode] [--encode]      (from ironwake/)

One command renders all: recipes.py -> master WAVs (48 kHz / 24-bit, assets/audio/sfx/work,
gitignored, source for the UE5 pack) -> Ogg Opus (assets/audio/sfx/<id>_<k>.ogg) ->
src/audio/sfx_table.js (files, durations, loop points, measured loudness; spread into the manifest).
Loops carry LOOP_PAD seconds of periodic material on both sides, so the runtime loops between
sample-exact points that codec priming / padding can never touch.
--encode skips the synthesis and encodes the masters already in work/ (bit rates changed).
--qc DIR measures the masters against the design targets and draws contact sheets (qc.py).
Deps: numpy scipy numba soundfile pyloudnorm, opusenc (opus-tools); matplotlib for --qc.
"""
import json
import os
import subprocess
import sys
import zlib

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, HERE)
from sdk import SR, R, N, finish, make_loop, limit, hp, db, balance  # noqa: E402
from recipes import SOUNDS  # noqa: E402

WORK = os.path.join(HERE, 'work')
TABLE = os.path.join(ROOT, 'src', 'audio', 'sfx_table.js')
LOOP_PAD = 0.1
RATE = 1.85          # recipes give the relative bit rate per sound (it was tuned to the old 1.5 MB budget); this scales all of them


def kbps(D):
    return min(128 if D['ch'] == 2 else 96, round(D['kbps'] * RATE))


def loudness(x):
    """(max momentary LUFS over 400 ms windows incl. silence-padded shorts, integrated for loops)."""
    import pyloudnorm as pyln
    m = pyln.Meter(SR, block_size=0.4)
    p = np.concatenate([np.zeros((N(0.4),) + x.shape[1:]), x, np.zeros((N(0.4),) + x.shape[1:])])
    from scipy.signal import lfilter
    y = p if p.ndim == 2 else p[:, None]
    e = 0
    for ch in range(y.shape[1]):
        s = y[:, ch]
        for f in m._filters.values():
            s = lfilter(f.b, f.a, s)
        c = np.cumsum(s * s)
        w = N(0.4)
        e = e + (c[w:] - c[:-w]) / w
    return -0.691 + 10 * np.log10(np.max(e) + 1e-12)


def render(id, k):
    D = SOUNDS[id]
    r = R(zlib.crc32(f'{id}:{k}'.encode()))
    x = D['fn'](r, k)
    assert np.all(np.isfinite(x)), id
    if D['loop']:
        sec, xf = D['loop']
        tone = (lambda s: balance(s, D['tone'])) if D['tone'] else (lambda s: s)
        if xf:                       # filter BEFORE folding, so the fold stays seamless
            x = make_loop(tone(hp(x, D['lo'], 2)), sec, xf)
        else:                        # already periodic: filter three periods, keep the middle
            x = tone(hp(np.concatenate([x, x, x]), D['lo'], 2))[N(sec):N(2 * sec)]
        x = x - np.mean(x, axis=0)
        t3 = np.concatenate([x, x, x])
        x = limit(t3 * (db(-14) / (np.sqrt(np.mean(x * x)) + 1e-9)), D['peak'])[N(sec):N(2 * sec)]   # loops: -14 dBFS RMS
        return x
    x = finish(x, D['peak'], D['lo'], thr=D['thr'], tone=D['tone'], push=D['push'])
    return x


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    qc = sys.argv[sys.argv.index('--qc') + 1] if '--qc' in sys.argv else None
    if qc in args:
        args.remove(qc)
    ids = [i for i in SOUNDS if not args or i in args]
    os.makedirs(WORK, exist_ok=True)
    table = {}
    if os.path.exists(TABLE):
        s = open(TABLE).read()
        s = s[s.index('SFX_TABLE = ') + 12:]
        table = json.loads(s[:s.index(';\n')])
    table = {i: v for i, v in table.items() if i in SOUNDS}
    for id in ids:
        D = SOUNDS[id]
        rows = []
        for k in range(D['n']):
            wav = os.path.join(WORK, f'{id}_{k + 1}.wav')
            if '--encode' in sys.argv and os.path.exists(wav):
                x = sf.read(wav)[0]
            else:
                x = render(id, k)
                sf.write(wav, x, SR, subtype='PCM_24')
            enc = x
            if D['loop']:
                p = N(LOOP_PAD)
                enc = np.concatenate([x[-p:], x, x[:p]])
            tmp = os.path.join(WORK, '_enc.wav')
            sf.write(tmp, enc, SR, subtype='PCM_24')
            out = os.path.join(HERE, f'{id}_{k + 1}.ogg')
            if '--no-encode' not in sys.argv:
                subprocess.check_call(['opusenc', '--quiet', '--music', '--cvbr', '--comp', '10', '--bitrate', str(kbps(D)),
                                       '--discard-comments', '--serial', '1', '--padding', '0', tmp, tmp + '.ogg'])
                os.replace(tmp + '.ogg', out)      # the game may be running from this folder
            rows.append(dict(dur=round(len(x) / SR, 4), lufs=round(float(loudness(x)), 1)))
            os.remove(tmp)
        table[id] = dict(n=D['n'], ch=D['ch'], dur=max(q['dur'] for q in rows), lufs=round(float(np.mean([q['lufs'] for q in rows])), 1))
        if D['loop']:
            table[id]['loop'] = [LOOP_PAD, round(LOOP_PAD + D['loop'][0], 6)]
        kb = sum(os.path.getsize(os.path.join(HERE, f'{id}_{k + 1}.ogg')) for k in range(D['n'])) / 1024 if '--no-encode' not in sys.argv else 0
        print(f'{id:18s} x{D["n"]} {table[id]["dur"]:5.2f}s  {table[id]["lufs"]:6.1f} LUFS-M  {kb:6.1f} KB', flush=True)
    table = {i: table[i] for i in SOUNDS if i in table}
    keep = {f'{i}_{k + 1}.ogg' for i, v in table.items() for k in range(v['n'])}
    for f in os.listdir(HERE):
        if f.endswith('.ogg') and f not in keep:
            os.remove(os.path.join(HERE, f))
    with open(TABLE, 'w') as f:
        f.write('// src/audio/sfx_table.js - GENERATED by assets/audio/sfx/build_sfx.py (do not edit).\n')
        f.write('// Rendered effects: n variants (manifest ids sfx_<id>_<1..n>), channels, longest duration (s),\n')
        f.write('// mean max-momentary loudness (LUFS), loop = [loopStart, loopEnd] seconds inside the file.\n')
        f.write('export const SFX_TABLE = ' + json.dumps(table).replace('}, "', '},\n "') + ';\n\n')
        f.write('/** Manifest entries for every rendered file (spread into src/manifest.js). */\n')
        f.write('export const SFX_MANIFEST = {};\n')
        f.write('for (const id in SFX_TABLE) for (let k = 1; k <= SFX_TABLE[id].n; k++) {\n')
        f.write("  SFX_MANIFEST[`sfx_${id}_${k}`] = { url: `assets/audio/sfx/${id}_${k}.ogg`, type: 'audio' };\n}\n")
    tot = sum(os.path.getsize(os.path.join(HERE, f)) for f in os.listdir(HERE) if f.endswith('.ogg'))
    print(f'{len(table)} ids, {sum(v["n"] for v in table.values())} files, {tot / 1024:.0f} KB; decoded {sum(v["dur"] * v["n"] * v["ch"] for v in table.values()) * SR * 4 / 2 ** 20:.0f} MB')
    if qc:
        import qc as Q
        sys.exit(0 if Q.main(qc, ids) else 1)


if __name__ == '__main__':
    main()
