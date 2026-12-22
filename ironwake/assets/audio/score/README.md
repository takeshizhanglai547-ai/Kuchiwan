# PIER SEVEN - the IRONWAKE score

Original music, written as code. One command renders everything:

    python assets/audio/score/build.py            # all cues (about 25 min on 4 busy cores)
    python assets/audio/score/build.py act3       # one cue
    python assets/audio/score/build.py --check    # note data only: consonance report, seconds
    python assets/audio/score/build.py --encode   # re-encode the WAV mixes in work/ after changing KBPS
    python assets/audio/score/analyze.py act3     # LUFS, true peak, balance, seam, chroma + PNG in work/

Needs: numpy, scipy, numba, soundfile, matplotlib; libfluidsynth 3, opusenc, ffmpeg; the soundfonts
FluidR3_GM.sf2 (Frank Wen, MIT) and MuseScore_General.sf3 (S. Christian Collins, MIT) in /usr/share/sounds.

| File | Role |
|---|---|
| `motif.py` | WAKE motif (D A Bb G), the 8-bar theme, its harmony and counter-melody |
| `theory.py` | notation, harmony, voice leading, ostinati, the dissonance check |
| `sampler.py`, `dsp.py` | layered soundfont sections; synth voices, distorted string, foundry percussion, hall, dynamics |
| `engine.py`, `kit.py` | lines -> buses -> stems -> master -> Opus + MIDI; percussion and transition writing |
| `cue_*.py` | one composition each |
| `cues.json` | cue sheet read by the game: tempo, bars, loop start / length in samples, key, LUFS, sections |
| `midi/*.mid` | every line as MIDI, sections as markers (for a real sample library) |
| `work/` (not in git) | 24-bit WAV `<cue>_full` / `<cue>_calm` and FLAC group stems, for the UE pack |

Combat cues are two additive stems: `base` = calm version, `base + add` = full version. The files hold 0.5 s
of wrapped audio before and after the loop: loop `start` .. `start + samples` (48 kHz).
The runtime is `src/audio/score.js`.
