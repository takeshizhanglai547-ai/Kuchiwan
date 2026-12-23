"""Render the whole score:  python build.py [cue ...] [--check | --encode]
--check = note data only (consonance report); --encode = re-encode the WAV mixes in work/ (bit rates: KBPS).
Writes <cue>*.ogg (Opus), midi/*.mid, cues.json; WAV mixes and FLAC stems go to work/ (gitignored)."""
import importlib
import json
import os
import sys
import time
import numpy as np
import dsp
from dsp import SR
import soundfile as sf
from engine import HERE, PRE, WORK, encode, opus_decode

# kbit/s per stem: about 105 kbit/s for the full mix, split so that the calm bed stays clean on its own (budget: 13 MB)
KBPS = dict(title=dict(add=92), briefing=dict(add=80), act1=dict(base=38, add=46, lead=54), act2=dict(base=42, add=44, lead=50), act3=dict(base=40, add=46, lead=52),
            act4=dict(base=38, add=48, lead=56), boss2=dict(add=104), victory=dict(add=104), defeat=dict(add=96), results=dict(add=80))
ALL = ['title', 'briefing', 'act1', 'act2', 'act3', 'act4', 'boss2', 'victory', 'defeat', 'results']


def main():
    names = [a for a in sys.argv[1:] if not a.startswith('-')] or ALL
    table = os.path.join(HERE, 'cues.json')
    T = json.load(open(table)) if os.path.exists(table) else {}
    for n in names:
        t0 = time.time()
        if '--encode' in sys.argv:
            r = lambda k: sf.read(f'{WORK}/{n}_{k}.wav', dtype='float32')[0].T
            full = r('full'); three = len(T[n]['files']) > 2; b, d = (r('calm'), r('drive')) if three else (None, None)
            encode(n, dict(base=b, add=d - b, lead=full - d) if three else dict(add=full), KBPS[n], T[n]['loop'])
            dec = sum(opus_decode(os.path.join(HERE, f)) for f in T[n]['files'].values())
            T[n]['truePeakDb'] = round(float(dsp.todb(dsp.true_peak(dec))), 2); json.dump(T, open(table, 'w'), indent=1)
            print(n, 'encoded, true peak', T[n]['truePeakDb']); continue
        c = importlib.import_module('cue_' + n).build()
        cl, rep = c.check()
        print(f'== {n}: {c.N / SR:.1f} s, {len(c.midi)} lines, note check: {len(cl)} semitone clashes >= 1.5 beats')
        for x in cl[:12]: print('   ', x)
        low = {k: v for k, v in rep.items() if v[1] < .97}
        if low: print('    lines off scale (chord share, scale share):', low)
        if '--check' in sys.argv: continue
        st = c.finish()
        full = sum(st.values())
        info = dict(title=c.title, bpm=c.bpm, bars=c.bars if c.loop else None, key=c.key[1], loop=c.loop, seconds=round(c.N / SR, 4), samples=c.N, beatsPerBar=4,
                    start=PRE if c.loop else 0, lufs=round(dsp.lufs(full, c.loop), 2), truePeakDb=round(float(dsp.todb(dsp.true_peak(full))), 2),
                    sections=[dict(name=a, bar=int(b // 4)) for a, b in c.sections])
        if len(st) > 1: info['calmLufs'] = round(dsp.lufs(st['base'], c.loop), 2)
        info['files'] = c.save(KBPS[n])
        dec = sum(opus_decode(os.path.join(HERE, f)) for f in info['files'].values())   # what the player hears
        info['truePeakDb'] = round(float(dsp.todb(dsp.true_peak(dec))), 2)
        T[n] = info
        if c.aud: print('   unmasked share:', c.aud)
        json.dump({k: T[k] for k in ALL if k in T}, open(table, 'w'), indent=1)
        print('  ', {k: v for k, v in info.items() if k not in ('sections',)}, 'eq', c.eq_applied[2::3], f'{time.time() - t0:.0f} s')


main()
