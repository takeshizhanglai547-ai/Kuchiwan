#!/usr/bin/env python3
"""assets/audio/build_vo.py - handler LEDGER's voice-over, rendered OFFLINE (owner: audio designer).

    python assets/audio/build_vo.py [key ...] [--check] [--wav DIR]     (from ironwake/)

No recorded dialogue: the lines are spoken by Kokoro-82M (hexgrad, Apache-2.0; ONNX weights from the npm
packages kokoro-fp32a/b/c-shards, voice styles from the npm package kokoro-js, fetched once with `npm pack`
into ~/.cache/ironwake-kokoro and checked by SHA-256) and turned into a comm transmission:

    authored phonemes per line (LINES: every name and callsign is spelled out, nothing is guessed)
      -> Kokoro 24 kHz, one fixed voice blend (VOICE), pace per line
      -> phrase leveling (+-6 dB, 0.4 s window: unstressed words and line ends stay audible)
      -> band 190 Hz - 6.2 kHz, presence +3 dB at 2.6 kHz, de-mud -2 dB at 420 Hz
      -> gentle 2.5:1 compression, light saturation (THD a few %; the old chain drove 4:1 into a hard shaper)
      -> -17 dBFS speech RMS, peak -1.5 dBFS -> MP3 40 kbit/s mono, 24 kHz (MP3 so that
         the handler also speaks in browsers without Ogg Opus support)

The static bed, squelch clicks and carrier tail are added LIVE by src/audio/voice.js.
Subtitle text comes from src/ui/radio.js + the briefing intel in src/ui/menus.js (vo_lines.mjs); a line whose
subtitle no longer matches SAYS stops the build. Writes vo/radio_<key>.mp3 and src/audio/vo_table.js.
Build deps (PyPI): onnxruntime numpy scipy soundfile lameenc. --check needs faster-whisper + the Whisper-small
weights (npm @skillninja/shortmovie-telop-model-p0..p3, MIT) and prints the word error rate of the shipped files.
"""
import glob
import hashlib
import json
import os
import re
import subprocess
import sys

import lameenc
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfiltfilt, resample_poly, lfilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'vo')
TABLE = os.path.join(ROOT, 'src', 'audio', 'vo_table.js')
CACHE = os.environ.get('IRONWAKE_TTS', os.path.join(os.path.expanduser('~'), '.cache', 'ironwake-kokoro'))
SHA = '8fbea51ea711f2af382e88c833d9e288c6dc82ce5e98421ea61c058ce21a34cb'
SR = 24000
KBPS = 40

VOICE = {'am_michael': 0.55, 'am_onyx': 0.45}
WZO = 'wˈAk zˈɪɹO wˈʌn'
# key: (pace, spoken words, [phoneme phrases rendered separately, joined by GAP s])
LINES = {
    'start': (0.87, 'wake zero one you are on the pier picket squad dead ahead five walkers take them apart',
              [f'{WZO}, ju ɑɹ ˌɔn ðə pˈɪɹ. pˈɪkɪt skwˈɑd, dˈɛd əhˈɛd: fˈIv wˈɔkəɹz. tˈAk ðˌɛm əpˈɑɹt.']),
    'mt_half': (0.79, 'three down watch your e n do not let it hit the red',
                ['θɹˈi dˈWn. wˈɑʧ jʊɹ ˈi ˈɛn. dˈu nˌɑt lˈɛt ɪt hˈɪt ðə ɹˈɛd.']),
    'relays': (0.9, 'squad is scrap three relay generators feed the port grid cut them',
               ['skwˈɑd ɪz skɹˈæp. θɹˈi ɹˈilˌA ʤˈɛnəɹˌATəɹz fˈid ðə pˈɔɹt ɡɹˈɪd. kˈʌt ðˈɛm.']),
    'relay_last': (0.88, 'one relay left grauwerk will not ignore this',
                   ['wˈʌn ɹˈilˌA lˈɛft. ɡɹˈWwˌɜɹk wɪl nˈɑt ɪɡnˈɔɹ ðˈɪs.']),
    'storm': (0.82, 'ash front is coming in off the water you will lose the horizon so will they',
              ['ˈæʃ fɹˈʌnt ɪz kˈʌmɪŋ ˈɪn, ˈɔf ðə wˈɔTəɹ. ju wɪl lˈuz ðə həɹˈIzᵊn. sˈO wɪl ðˈA.']),
    'relay_first': (0.88, 'one relay down that sector just went dark expect company',
                    ['wˈʌn ɹˈilˌA dˈWn. ðˈæt sˈɛktəɹ ʤˌʌst wˌɛnt dˈɑɹk. ɪkspˈɛkt kˈʌmpəni.']),
    'heavy': (0.88, 'the grid is dead but something out there is still drawing power h v nine siege class bulwark',
              ['ðə ɡɹˈɪd ɪz dˈɛd, bˌʌt sˈʌmθɪŋ ˈWt ðˈɛɹ ɪz stˈɪl dɹˈɔɪŋ pˈWəɹ.', 'ˈAʧ vˈi nˈIn, sˈiʤ klˈæs. bˈʊlwəɹk.']),
    'heavy_shield': (0.86, 'its shield is open put everything you have into it',
                     ['ɪts ʃˈild ɪz ˈOpᵊn! pˌʊt ˈɛvɹiθˌɪŋ ju hˈæv ˈɪntu ɪt!']),
    'heavy_down': (0.88, 'bulwark is down that was an expensive machine not ours',
                   ['bˈʊlwəɹk ɪz dˈWn. ðˈæt wʌz ən ɪkspˈɛnsɪv məʃˈin. nˈɑt ˈWəɹz.']),
    'furnace': (0.84, 'they tapped the furnace slag is running under the deck if the ground glows do not be there',
                ['ðˌA tˈæpt ðə fˈɜɹnəs. slˈæɡ ɪz ɹˈʌnɪŋ ˈʌndəɹ ðə dˈɛk. ɪf ðə ɡɹˈWnd ɡlˈOz, dˈu nˌɑt bˈi ðˌɛɹ.']),
    'checkpoint': (0.86, 'link restored you are patched up and reloaded wake zero one same job do it better',
                   [f'lˈɪŋk ɹəstˈɔɹd. ju ɑɹ pˈæʧt ˈʌp ænd ɹilˈOdᵻd, {WZO}. sˈAm ʤˈɑb. dˈu ɪt bˈɛTəɹ.']),
    'boss': (0.92, "fast heat signature inbound that is grauwerk's rig cinderhound do not let it corner you",
             ['fˈæst hˈit sˈɪɡnəʧəɹ, ˈɪnbˌWnd! ðˈæt ɪz ɡɹˈWwˌɜɹks ɹˈɪɡ, sˈɪndəɹhˌWnd. dˈu nˌɑt lˈɛt ɪt kˈɔɹnəɹ ju.']),
    'boss_stagger': (0.92, 'it is reeling hit it now', ['ɪt ɪz ɹˈilɪŋ! hˈɪt ɪt nˈW!']),
    'boss_half': (0.88, 'it is bleeding coolant stay on it', ['ɪt ɪz blˈidɪŋ kˈulənt. stˈA ˈɔn ɪt.']),
    'low_ap': (0.86, 'your frame is coming apart wake zero one use a repair kit',
               [f'jʊɹ fɹˈAm ɪz kˈʌmɪŋ əpˈɑɹt, {WZO}! jˈuz ɐ ɹəpˈɛɹ kˈɪt.']),
    'complete': (0.88, 'target down pier seven is quiet good work payment is cleared',
                 ['tˈɑɹɡət dˈWn. pˈɪɹ sˈɛvən ɪz kwˈIət. ɡˈʊd wˈɜɹk. pˈAmənt ɪz klˈɪɹd.']),
    'failed': (0.9, 'wake zero one respond signal lost contract void',
               [f'{WZO}, ɹəspˈɑnd...', 'sˈɪɡnəl lˈɔst. kˈɑntɹækt vˈYd.']),
    'timeout': (0.86, 'out of time grauwerk reinforcements are on the pier pull out',
                ['ˈWt ʌv tˈIm. ɡɹˈWwˌɜɹk ɹˌiɪnfˈɔɹsmənts ɑɹ ˌɔn ðə pˈɪɹ. pˈʊl ˈWt!']),
    'brief': (0.92, "ledger here grauwerk consolidated security still holds pier seven of the halvard deep foundry a p k two picket "
                   "walker squad patrols the ore yard with gnat drones in support three relay generators on the far quay feed the "
                   "port's defense grid break the squad cut the relays and deal with whatever answers the alarm intercepts mention "
                   "a rival rig on standby payment on completion wake zero one",
              ['lˈɛʤəɹ hˈɪɹ. ɡɹˈWwˌɜɹk kənsˈɑlədˌATəd səkjˈʊɹəTi stˈɪl hˈOldz pˈɪɹ sˈɛvən ʌv ðə hˈælvəɹd dˈip fˈWndɹi.',
               'ɐ pˈi kˈA tˈu, pˈɪkɪt wˈɔkəɹ skwˈɑd, pətɹˈOlz ði ˈɔɹ jˈɑɹd, wɪð nˈæt dɹˈOnz ɪn səpˈɔɹt.',
               'θɹˈi ɹˈilˌA ʤˈɛnəɹˌATəɹz, ɔn ðə fˈɑɹ kˈi, fˈid ðə pˈɔɹts dəfˈɛns ɡɹˈɪd.',
               'bɹˈAk ðə skwˈɑd, kˈʌt ðə ɹˈilˌAz, ænd dˈil wɪð wʌTˈɛvəɹ ˈænsəɹz ði əlˈɑɹm.',
               f'ˈɪntəɹsˌɛpts mˈɛnʃən ɐ ɹˈIvəl ɹˈɪɡ ɔn stˈændbˌI. pˈAmənt ɔn kəmplˈiʃən, {WZO}.']),
}
GAP = {'brief': .26, 'heavy': .3, 'failed': .55}
VOCAB = {';': 1, ':': 2, ',': 3, '.': 4, '!': 5, '?': 6, '—': 9, '…': 10, ' ': 16, 'A': 24, 'I': 25, 'O': 31, 'Q': 33, 'T': 36, 'W': 39, 'Y': 41, 'ᵊ': 42,
         'a': 43, 'b': 44, 'd': 46, 'e': 47, 'f': 48, 'h': 50, 'i': 51, 'j': 52, 'k': 53, 'l': 54, 'm': 55, 'n': 56, 'o': 57, 'p': 58, 's': 61, 't': 62, 'u': 63,
         'v': 64, 'w': 65, 'z': 68, 'ɑ': 69, 'ɐ': 70, 'ɒ': 71, 'æ': 72, 'ɔ': 76, 'ð': 81, 'ʤ': 82, 'ə': 83, 'ɛ': 86, 'ɜ': 87, 'ɡ': 92, 'ɪ': 102, 'ŋ': 112,
         'θ': 119, 'ɹ': 123, 'ʃ': 131, 'ʧ': 133, 'ʊ': 135, 'ʌ': 138, 'ʒ': 147, 'ˈ': 156, 'ˌ': 157, 'ː': 158, 'ᵻ': 177}


# ------------------------------------------------------------------ engine
def npm(pkg):
    d = os.path.join(CACHE, 'pk', re.sub(r'[/@]', '_', pkg))
    if not os.path.isdir(d):
        os.makedirs(d)
        f = subprocess.check_output(['npm', 'pack', '--ignore-scripts', '--silent', pkg], cwd=d, text=True).split()[-1]
        subprocess.check_call(['tar', 'xzf', f], cwd=d)
        os.remove(os.path.join(d, f))
    return os.path.join(d, 'package')


def engine():
    import onnxruntime as ort
    m = os.path.join(CACHE, 'kokoro.onnx')
    if not os.path.exists(m):
        os.makedirs(CACHE, exist_ok=True)
        parts = [p for s in 'abc' for p in glob.glob(npm(f'kokoro-fp32{s}-shards') + '/*.part*.bin')]
        with open(m, 'wb') as f:
            for p in sorted(parts, key=lambda p: int(re.search(r'part(\d+)', p)[1])):
                f.write(open(p, 'rb').read())
    if hashlib.sha256(open(m, 'rb').read()).hexdigest() != SHA:
        raise SystemExit('kokoro.onnx: unexpected checksum')
    o = ort.SessionOptions()
    o.intra_op_num_threads, o.inter_op_num_threads = 2, 1
    vd = npm('kokoro-js') + '/voices/'
    style = sum(w * np.fromfile(f'{vd}{k}.bin', '<f4').reshape(-1, 1, 256) for k, w in VOICE.items()).astype('f4')
    s = ort.InferenceSession(m, o)

    def say(ph, pace):
        ids = [VOCAB[c] for c in ph]
        return s.run(None, dict(input_ids=np.array([[0, *ids, 0]], np.int64), style=style[len(ids)], speed=np.array([pace], 'f4')))[0][0].astype(float)
    return say


# ------------------------------------------------------------------ radio chain
CHAIN = dict(lo=190, hi=6200, thr=-24.0, ratio=2.5, drive=.55, level=.6, rms=-17.0, peak=-1.5)
CHAIN_KEY = {'brief': dict(lo=120, hi=9000, drive=.3)}      # a recorded sortie message, not a field channel


def peaking(x, f0, q, g):
    a = 10 ** (g / 40)
    w = 2 * np.pi * f0 / SR
    al = np.sin(w) / (2 * q)
    n, d = np.array([1 + al * a, -2 * np.cos(w), 1 - al * a]), np.array([1 + al / a, -2 * np.cos(w), 1 - al / a])
    return lfilter(n / d[0], d / d[0], x)


def smooth(e, sec):
    k = np.hanning(max(3, int(sec * SR)) | 1)
    return np.convolve(e, k / k.sum(), 'same')


def follow(e, att, rel):
    ka, kr = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR))
    o = np.empty_like(e)
    s = 0.0
    for i, v in enumerate(e):
        k = ka if v > s else kr
        s = k * s + (1 - k) * v
        o[i] = s
    return o


def active(x):
    r = np.sqrt(smooth(x * x, .03))
    return r > r.max() * .06


def radio_chain(x, C):
    x = sosfiltfilt(butter(2, [C['lo'], C['hi']], 'bandpass', fs=SR, output='sos'), x)
    x = peaking(peaking(x, 2600, .9, 3.0), 420, 1.0, -2.0)
    x = x / np.sqrt(np.mean(x[active(x)] ** 2)) * .1
    # phrase leveling: slow gain toward the speech level, frozen in the pauses
    a = active(x).astype(float)
    r = np.sqrt((smooth(x * x * a, .4) + 1e-9) / (smooth(a, .4) + 1e-3))
    g = np.clip((.1 / np.maximum(r, 1e-4)) ** C['level'], .5, 2.0)
    w = smooth(a, .25)
    x = x * smooth(1 + (g - 1) * np.minimum(1, w * 2), .1)
    e = 20 * np.log10(follow(np.abs(x), .004, .12) + 1e-6)
    x = x * 10 ** (-np.maximum(0, e - C['thr']) * (1 - 1 / C['ratio']) / 20)
    x = x / np.sqrt(np.mean(x[active(x)] ** 2)) * .22
    y = resample_poly(x, 4, 1)
    d = C['drive']
    y = np.tanh(d * (y + .08 * y * y)) / d if d else y
    x = resample_poly(y, 1, 4)[:len(x)]
    x = sosfiltfilt(butter(2, [C['lo'], C['hi']], 'bandpass', fs=SR, output='sos'), x)
    x *= 10 ** (C['rms'] / 20) / np.sqrt(np.mean(x[active(x)] ** 2))
    lim = 10 ** (C['peak'] / 20)
    k = lim * .75
    return np.where(np.abs(x) > k, np.sign(x) * (k + (lim - k) * np.tanh((np.abs(x) - k) / (lim - k))), x)


def trim(x, pre=.04, post=.09):
    i = np.nonzero(np.abs(x) > .006 * np.max(np.abs(x)) + .002)[0]
    y = x[max(0, i[0] - int(pre * SR)):i[-1] + int(post * SR)].copy()
    f = int(.008 * SR)
    y[:f] *= np.linspace(0, 1, f)
    y[-5 * f:] *= np.linspace(1, 0, 5 * f)
    return y


def words(s):
    for a, b in ((r'WAKE-01', 'wake zero one'), (r'PK-2', 'p k two'), (r'HV-9', 'h v nine'), (r'\bEN\b', 'e n'), (r'Pier 7', 'pier seven')):
        s = re.sub(a, b, s)
    return re.findall(r"[a-z']+", s.lower())


def wer(r, h):
    D = np.zeros((len(r) + 1, len(h) + 1), int)
    D[:, 0], D[0] = range(len(r) + 1), range(len(h) + 1)
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            D[i, j] = min(D[i - 1, j] + 1, D[i, j - 1] + 1, D[i - 1, j - 1] + (r[i - 1] != h[j - 1]))
    return D[-1, -1] / len(r)


def norm(h):
    """Recogniser spelling -> spoken words (digits, joined callsigns, homophones that no listener could tell apart)."""
    h = h.lower().replace('-', ' ')
    for a, b in ((r'\b0?1\b|\b01\b', lambda m: 'zero one' if m[0] == '01' else 'one'), (r'\b2\b', 'two'), (r'\b3\b', 'three'), (r'\b5\b', 'five'), (r'\b7\b', 'seven'), (r'\b9\b', 'nine'),
                 (r'\bhv\b|h\.v\.|\bhv9\b', 'h v'), (r'\bpk\b|p\.k\.', 'p k'), (r'\ben\b|e\.n\.', 'e n'), (r'\bpeer\b', 'pier'), (r'\bnat\b', 'gnat'), (r'\bkey\b', 'quay'),
                 (r"\bit's\b", 'it is'), (r"\bthat's\b", 'that is'), (r"\bdon't\b", 'do not'), (r"\byou're\b", 'you are'), (r"\byou'll\b", 'you will'), (r"\bsquad's\b", 'squad is')):
        h = re.sub(a, b, h)
    return re.findall(r"[a-z']+", h)


def main():
    argv = sys.argv[1:]
    wav = argv[argv.index('--wav') + 1] if '--wav' in argv else None
    only = [a for a in argv if not a.startswith('--') and a != wav]
    src = json.loads(subprocess.check_output(['node', os.path.join(HERE, 'vo_lines.mjs')], cwd=ROOT))
    for k, L in src.items():
        if k not in LINES or words(L['en']) != words(LINES[k][1]):
            raise SystemExit(f'{k}: the subtitle changed, update LINES\n  subtitle {" ".join(words(L["en"]))}')
    prev = open(TABLE).read()
    table = json.loads(prev[prev.index('= {') + 2:prev.rindex('}') + 1])
    say = engine()
    os.makedirs(OUT, exist_ok=True)
    tot = 0
    for k, L in src.items():
        out = os.path.join(OUT, f'radio_{k}.mp3')
        if not only or k in only:
            pace, _, ph = LINES[k]
            gap = np.zeros(int(GAP.get(k, .2) * SR))
            xs = [trim(say(p, pace)) for p in ph]
            dry = np.concatenate([y for i, x in enumerate(xs) for y in ((gap, x) if i else (x,))])
            y = np.concatenate([np.zeros(int(.03 * SR)), radio_chain(dry, {**CHAIN, **CHAIN_KEY.get(k, {})})])
            if wav:
                os.makedirs(wav, exist_ok=True)
                sf.write(f'{wav}/dry_{k}.wav', dry / np.max(np.abs(dry)) * .9, SR)
                sf.write(f'{wav}/radio_{k}.wav', y, SR)
            e = lameenc.Encoder()
            e.set_channels(1); e.set_in_sample_rate(SR); e.set_out_sample_rate(SR); e.set_bit_rate(KBPS); e.set_quality(2); e.silence()
            with open(out, 'wb') as f:
                f.write(e.encode((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()) + e.flush())
            table[k] = {'id': f'radio_{k}', 'en': L['en'], 'dur': round(len(y) / SR, 3)}
            print(f'{k:13s} {len(y) / SR:5.2f} s (hold {L.get("hold") or 0})  {len(words(L["en"])) / len(y) * SR * 60:4.0f} words/min  {os.path.getsize(out) / 1024:5.1f} KB', flush=True)
        tot += os.path.getsize(out)
    with open(TABLE, 'w') as f:
        f.write('// src/audio/vo_table.js - GENERATED by assets/audio/build_vo.py (do not edit).\n')
        f.write('// Handler LEDGER voice-over: line key -> manifest sample id (sfx_<id>), subtitle text, seconds.\n')
        f.write('export const VO_TABLE = ' + json.dumps({k: table[k] for k in src}, indent=1, ensure_ascii=False) + ';\n')
    print(f'total {tot / 1024:.0f} KB')
    if '--check' in argv:
        from vo_asr import recog
        ws = []
        for k, L in src.items():
            h = recog(os.path.join(OUT, f'radio_{k}.mp3'), CACHE, npm)
            ws.append((wer(words(L['en']), norm(h)), len(words(L['en']))))
            print(f'ASR {k:13s} {ws[-1][0]:.2f} | {h}', flush=True)
        print(f'word error rate: {sum(a * b for a, b in ws) / sum(b for _, b in ws):.3f} over all words, {np.mean([a for a, _ in ws]):.3f} mean per line')


if __name__ == '__main__':
    main()
