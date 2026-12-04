# Orchestral soundtrack revision

The game keeps its 51 original stage themes and boss/phase arrangements. The
revision adds sustained voice-led strings and cello, spaced French-horn calls,
woodwind answers and harp accompaniment, a quieter bridge and a full return.
Boss phase changes retain the faster arrangements. Pause, mute, iOS user-gesture
unlock, theme crossfades and the 72-music-voice limit remain active.

The lighter mix lowers the music bus and especially percussion, uses flute,
celesta, oboe and harp for normal-stage leads, brightens minor stage melodies
to major, and makes horn calls less frequent. Boss phases still accelerate,
with a smaller string section instead of a loud horn lead. Blade sounds are
separate from BGM and fire on the actual swing, including cuts that miss.

## Recorded instruments

19 selected notes from **VSCO 2 Community Edition**, recorded by **Sam Gossner
and Simon Dalzell**, with sample cutting by **Elan Hickler / Soundemote**.

- Official library: https://versilian-studios.com/vsco-community/
- Source: https://github.com/sgossner/VSCO-2-CE
- Pinned source revision: `440300901dfe9275fd84e0b7763af1f8443ae62e`
- License: **CC0 1.0**, reproduced in `VSCO-CC0-LICENSE.txt`.
- Included: violin section, cello section, French horn, flute, oboe and harp.

The compact bank is mono 22,050 Hz / 16-bit PCM. Sustain samples retain their
attack and use an 80 ms crossfade at the loop seam. Harp notes are one-shots.
Each source hash, measured fundamental, MIDI mapping, loop range and processed
hash is recorded in `orchestra-manifest.json`. The library uses different octave
naming conventions for harp and the other selected instruments; pitch mappings
were checked against the actual waveforms, rather than inferred only from names.

`tools/prepare-orchestra.py <original-wav-directory>` reproduces the bank. Original
recordings are not required to build the game; `tools/build25d.js` embeds the
tracked bank in the HTML. There are no runtime audio downloads, external music
services or codec decoding dependencies. Small procedural instruments remain for
effects and as an engine fallback when the optional bank is absent in CPU tools.

## Validation limits

CPU tests check actual emitted score events, sample scheduling, sustain loops,
pause/mute, voice limits and release. Browser QA separately renders real PCM via
Chrome's OfflineAudioContext and checks finite levels, stereo output and mixed
music/effects clipping. These checks do not replace listening on a physical iPad.
