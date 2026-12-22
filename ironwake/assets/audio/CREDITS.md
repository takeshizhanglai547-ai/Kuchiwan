# IRONWAKE audio - sources and licences

All music, sound effects and dialogue were made for this game. No sample library, soundfont, model or tool listed here
is shipped; the game ships only the rendered audio files.

| Part | Made with | Licence |
|---|---|---|
| Composition, arrangement, mix (`score/*.py`) | written for IRONWAKE | the project's own |
| Orchestral recordings in the score (horns, trombones, tuba, trumpet, bassoon, strings, piano, harp, timpani, bass drum) | VSCO 2 Community Edition, Versilian Studios (Sam Gossner, Simon Dalzell, Elan Hickler / Soundemote); from the npm packages `@minicut/music-samples-1`, `@minicut/music-samples-2` (1.0.0) and `tiny-orchestra` (0.2.0) | CC0 1.0 |
| Orchestral body layers, choir, percussion | FluidR3 GM (Frank Wen) | MIT, below |
| Orchestral body layers, strings, piano | MuseScore_General (S. Christian Collins; parts by Michael Cowgill, Frank Wen, Ethan Winer, Michael Schorsch) | MIT, below; parts CC0 / public domain |
| Synthesisers, distorted string, foundry percussion, hall | custom code (`score/dsp.py`) | the project's own |
| Sound effects (`sfx/`) | custom synthesis (`sfx/recipes.py`), no recordings | the project's own |
| Voice of LEDGER (`vo/`) | Kokoro-82M v1.0 text to speech (hexgrad) | Apache-2.0, see below |
| Renderers and encoders (not shipped) | FluidSynth (LGPL-2.1), Opus tools (BSD), LAME via lameenc (LGPL), ONNX Runtime (MIT) | - |
| Speech recognition used only to measure intelligibility (not shipped) | Whisper small (OpenAI), CTranslate2 build | MIT |

## Voice

The voice is synthetic: a blend of the stock Kokoro voices `am_michael` and `am_onyx`. It is not modelled on a particular
person. Weights and voice files are Apache-2.0 (<https://huggingface.co/hexgrad/Kokoro-82M>), which puts no
condition on generated audio.

Provenance of the build input: the ONNX weights come from the npm packages `kokoro-fp32a-shards`, `kokoro-fp32b-shards`
and `kokoro-fp32c-shards` (1.0.0), a third-party re-upload marked Apache-2.0; the voice styles come from `kokoro-js` (1.2.1),
published by the Kokoro project. SHA-256 of the joined model:
`8fbea51ea711f2af382e88c833d9e288c6dc82ce5e98421ea61c058ce21a34cb` (checked by `build_vo.py`; it was not compared with
the file on the original host).

## FluidR3 GM and MuseScore_General: copyright and MIT licence

    Fluid (R3) GM SoundFont
    Copyright (c) 2000-2002, 2008 Frank Wen
    Copyright (c) 2008 Toby Smithe (Debian packaging)
    Contributors: Suren M. Seron, Scott Hanan, Steve Aupperle, Chris Gillman, Alex Taubr, Chris Prola,
    Andrew Klenk, Winfried Hubbe, Dylan, Tim, Gort, Uros Katic, Ethan Winer

    Fluid (R3) Mono GM SoundFont
    Mono version Copyright (c) 2014-2017 Michael Cowgill
    Temple Blocks instrument Copyright (c) 2002 Ethan Winer
    Drumline Cymbals Copyright (c) 2016 Michael Schorsch

    MuseScore_General SoundFont
    Adaptation for MuseScore_General Copyright (c) 2018-2021 S. Christian Collins
    Debian packaging Copyright (c) 2018-2021 mirabilos
    MuseScore Drumline (MDL) samples (CC0) by S. Christian Collins and Amir Oosman
    Splendid Grand piano from AKAI S5000 (public domain)
    Marching cymbals: Versilian Community Sample Library (CC0) by Sam Gossner
    Ensemble strings: Versilian Studios Chamber Orchestra 2.1.1 Community Edition (CC0) by Sam Gossner, Simon Dalzell,
    Elan Hickler / Soundemote

    Permission is hereby granted, free of charge, to any person
    obtaining a copy of this software and associated documentation
    files (the "Software"), to deal in the Software without
    restriction, including without limitation the rights to use,
    copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the
    Software is furnished to do so, subject to the following
    conditions:

    The above copyright notice and this permission notice shall be
    included in all copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
    EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
    OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
    NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
    HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
    WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
    FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
    OTHER DEALINGS IN THE SOFTWARE.
