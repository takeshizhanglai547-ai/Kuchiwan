# -*- coding: utf-8 -*-
"""効果音を計算で作る（録音素材は使わない）。Pythonの標準機能だけで動く。UEへは WAV として渡す"""
import math
import random
import struct
import wave
from array import array

RATE = 22050
TAU = 2 * math.pi


class S:
    def __init__(self, sec, seed=1):
        self.n = int(sec * RATE)
        self.b = array('f', bytes(4 * self.n))
        self.r = random.Random(seed)

    def tone(self, f0, f1=None, t0=0.0, dur=None, vol=.5, decay=6.0, wave='sin', vib=0.0, attack=.004):
        """音程のある音。f0→f1 へ滑る"""
        f1 = f0 if f1 is None else f1
        dur = (self.n / float(RATE) - t0) if dur is None else dur
        a, m, ph = int(t0 * RATE), max(1, int(dur * RATE)), 0.0
        for i in range(m):
            if a + i >= self.n:
                break
            t = i / float(m)
            f = f0 * (f1 / f0) ** t if f0 > 0 and f1 > 0 else f0
            if vib:
                f *= 1 + vib * math.sin(TAU * 6 * i / RATE)
            ph += f / RATE
            p = ph % 1.0
            v = math.sin(TAU * p) if wave == 'sin' else (1.0 if p < .5 else -1.0) * .6 if wave == 'sq' else (2 * p - 1) * .7 if wave == 'saw' else (4 * abs(p - .5) - 1)
            e = min(1.0, i / (attack * RATE + 1)) * math.exp(-decay * i / RATE) * min(1.0, (m - i) / (.004 * RATE))
            self.b[a + i] += v * vol * e
        return self

    def noise(self, t0=0.0, dur=None, vol=.5, decay=12.0, lo=0.0, hi=1.0, hi2=None, attack=.001, flat=False):
        """ざらざらした音。hi=高い音をどれだけ通すか(0〜1)、lo=低い音をどれだけ切るか"""
        dur = (self.n / float(RATE) - t0) if dur is None else dur
        a, m = int(t0 * RATE), max(1, int(dur * RATE))
        x = y = 0.0
        for i in range(m):
            if a + i >= self.n:
                break
            w = self.r.random() * 2 - 1
            k = hi if hi2 is None else hi + (hi2 - hi) * i / m
            x += (w - x) * k
            y += (x - y) * lo
            e = min(1.0, i / (attack * RATE + 1)) * (1.0 if flat else math.exp(-decay * i / RATE)) * min(1.0, (m - i) / (.004 * RATE))
            self.b[a + i] += (x - y) * vol * e / max(.25, math.sqrt(k))
        return self

    def bell(self, f, t0=0.0, vol=.4, decay=3.0):
        for r, v, d in ((1, 1, 1), (2.01, .5, 1.5), (2.98, .35, 2.1), (4.2, .2, 3), (5.4, .12, 4)):
            self.tone(f * r, t0=t0, vol=vol * v, decay=decay * d)
        return self

    def loop(self, fade=.06):
        """つなぎ目が鳴らないよう、終わりを始まりへ重ねる"""
        k = int(fade * RATE)
        b = self.b
        for i in range(k):
            t = i / float(k)
            b[i] = b[i] * t + b[self.n - k + i] * (1 - t)
        self.b = b[:self.n - k]
        self.n -= k
        return self

    def write(self, path, peak=.85):
        m = max(1e-6, max(abs(v) for v in self.b))
        g = peak / m
        d = array('h', [int(max(-1.0, min(1.0, v * g)) * 32767) for v in self.b])
        if struct.pack('=H', 1) != struct.pack('<H', 1):
            d.byteswap()
        w = wave.open(path, 'wb')
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(d.tobytes())
        w.close()


def melody(notes, step, vol=.35, wav='tri', decay=5.0, tail=.4):
    s = S(len(notes) * step + tail)
    for i, n in enumerate(notes):
        if n:
            f = 440 * 2 ** ((n - 69) / 12.0)
            s.tone(f, t0=i * step, dur=step * 2 + .1, vol=vol, decay=decay, wave=wav)
            s.tone(f * 2, t0=i * step, dur=step + .1, vol=vol * .25, decay=decay * 1.6)
    return s


def _engine():
    s = S(1.06, 3)
    for i in range(s.n):       # 単気筒寄りの、ぽこぽこした音。24Hz×1秒でつながる
        t = i / float(RATE)
        p = (t * 24) % 1.0
        e = math.exp(-7 * p)
        s.b[i] = e * math.sin(TAU * 86 * t) * .7 + e * math.sin(TAU * 43 * t + .4) * .5 + .16 * math.sin(TAU * 172 * t) * e
    s.noise(vol=.10, hi=.25, lo=.02, flat=True)
    return s.loop()


def _siren():
    s = S(4.06)
    ph = 0.0
    for i in range(s.n):
        t = (i / float(RATE)) % 4.0
        f = 440 + 430 * (.5 - .5 * math.cos(TAU * t / 4.0))
        ph += f / RATE
        s.b[i] = .5 * math.sin(TAU * ph) + .18 * math.sin(TAU * 2 * ph) + .1 * math.sin(TAU * 3 * ph)
    return s.loop()


def _train():
    s = S(2.06, 8)
    s.noise(vol=.35, hi=.12, lo=.01, flat=True)
    for t in (0.1, .28, 1.1, 1.28):
        s.tone(110, 60, t0=t, dur=.16, vol=.8, decay=22)
        s.noise(t0=t, dur=.08, vol=.5, hi=.6, decay=40)
    for i in range(s.n):
        s.b[i] += .16 * math.sin(TAU * 55 * i / RATE) + .1 * math.sin(TAU * 82 * i / RATE)
    return s.loop()


def _crossing():
    s = S(1.0)
    for k, t in enumerate((0, .5)):
        s.bell(700 if k == 0 else 560, t0=t, vol=.4, decay=7)
    return s


def _neigh():
    s = S(1.3, 4)
    s.tone(1150, 480, vol=.4, decay=1.2, wave='saw', vib=.09, attack=.05)
    s.tone(1720, 700, vol=.15, decay=1.6, vib=.09, attack=.05)
    return s.noise(vol=.12, hi=.5, lo=.1, decay=2, attack=.08)


# 名前 → 作り方。名前は C++ の PlaySfx / LoadSfx と同じ
SFX = {
    'engine': _engine, 'siren': _siren, 'train': _train, 'crossing': _crossing, 'neigh': _neigh,
    'hoof': lambda: S(.8, 2).tone(210, 120, dur=.07, vol=.7, decay=40).noise(dur=.05, vol=.5, hi=.5, decay=60).tone(180, 110, t0=.2, dur=.07, vol=.6, decay=40).noise(t0=.2, dur=.05, vol=.4, hi=.5, decay=60).tone(220, 120, t0=.4, dur=.07, vol=.7, decay=40).noise(t0=.4, dur=.05, vol=.5, hi=.5, decay=60),
    'horn': lambda: S(.7).tone(415, vol=.35, decay=.2, wave='sq', attack=.01).tone(523, vol=.3, decay=.2, wave='sq', attack=.01),
    'crash': lambda: S(1.0, 5).noise(vol=.9, hi=.8, hi2=.15, decay=6).tone(150, 50, vol=.7, decay=9).bell(1330, t0=.03, vol=.10, decay=9).noise(t0=.12, vol=.3, hi=.9, lo=.3, decay=9),
    'hit': lambda: S(.25, 6).tone(190, 70, vol=.9, decay=24).noise(dur=.06, vol=.7, hi=.45, decay=50),
    'splash': lambda: S(1.0, 7).noise(vol=.8, hi=.5, hi2=.12, lo=.03, decay=5, attack=.02).noise(t0=.1, vol=.3, hi=.9, lo=.2, decay=7, attack=.05),
    'door': lambda: S(.5, 8).noise(dur=.36, vol=.35, hi=.3, lo=.05, flat=True, attack=.08).tone(170, 90, t0=.36, dur=.1, vol=.8, decay=30),
    'glass': lambda: S(1.0, 9).noise(dur=.1, vol=.6, hi=.95, lo=.4, decay=30).bell(2900, vol=.22, decay=8).bell(3700, t0=.05, vol=.2, decay=10).bell(4400, t0=.13, vol=.16, decay=9).bell(3300, t0=.24, vol=.12, decay=9),
    'break': lambda: S(.6, 10).noise(vol=.9, hi=.6, hi2=.2, decay=12).tone(320, 120, dur=.1, vol=.5, decay=30, wave='tri').noise(t0=.1, vol=.45, hi=.5, decay=16).noise(t0=.22, vol=.3, hi=.5, decay=18),
    'explosion': lambda: S(2.2, 11).noise(vol=1.0, hi=.5, hi2=.03, decay=2.2).tone(75, 28, vol=.9, decay=2.4),
    'chime_note': lambda: S(1.7).bell(523, vol=.45, decay=2.2).bell(659, t0=.42, vol=.4, decay=2.2).bell(784, t0=.84, vol=.4, decay=2.2),
    'chime': lambda: S(1.6).bell(988, vol=.4, decay=3).bell(784, t0=.38, vol=.4, decay=3),
    'wanted': lambda: melody([76, 82, 76, 82], .12, wav='sq', vol=.3, decay=4),
    'swing': lambda: S(.28, 12).noise(vol=.7, hi=.12, hi2=.5, lo=.05, flat=True, attack=.12),
    'empty': lambda: S(.12, 13).noise(dur=.02, vol=.6, hi=.9, lo=.3, decay=120).tone(1500, dur=.03, vol=.3, decay=90),
    'reload': lambda: S(.55, 14).noise(dur=.04, vol=.6, hi=.8, lo=.2, decay=70).tone(900, dur=.04, vol=.3, decay=80).noise(t0=.32, dur=.05, vol=.8, hi=.7, lo=.15, decay=60).tone(620, t0=.32, dur=.05, vol=.4, decay=70),
    'shotgun': lambda: S(1.1, 15).noise(vol=1.0, hi=.9, hi2=.08, decay=8).tone(120, 45, vol=.8, decay=12).noise(t0=.05, vol=.3, hi=.1, decay=3),
    'airgun': lambda: S(.25, 16).noise(vol=.7, hi=.9, lo=.25, decay=35).tone(700, 250, dur=.06, vol=.4, decay=50),
    'rocket': lambda: S(1.3, 17).noise(vol=.7, hi=.8, hi2=.3, lo=.1, decay=1.5, attack=.03).tone(900, 2600, vol=.3, decay=1.5, attack=.04),
    'throw': lambda: S(.25, 18).noise(vol=.6, hi=.15, hi2=.4, flat=True, attack=.1),
    'jump': lambda: S(.22, 19).noise(vol=.35, hi=.25, decay=14, attack=.02).tone(240, 380, vol=.25, decay=14),
    'select': lambda: S(.08).tone(880, vol=.4, decay=40, wave='tri'),
    'confirm': lambda: S(.25).tone(660, dur=.08, vol=.4, decay=16, wave='tri').tone(990, t0=.07, vol=.4, decay=18, wave='tri'),
    'buy': lambda: S(.8).bell(1568, vol=.35, decay=7).bell(2093, t0=.09, vol=.4, decay=5),
    'jizo': lambda: S(2.4).bell(523, vol=.45, decay=1.6).bell(784, t0=.12, vol=.25, decay=1.8),
    'secret': lambda: melody([67, 71, 74, 79, 83], .09, decay=4, tail=.9),
    'mission_pass': lambda: melody([67, 67, 67, 72, 0, 76, 0, 79, 79, 0, 84], .13, wav='sq', vol=.28, decay=3.2, tail=1.0),
    'mission_fail': lambda: melody([64, 0, 62, 0, 59, 0, 55, 55], .17, vol=.4, decay=3, tail=.9),
    'beat': lambda: S(.5, 20).tone(140, 62, vol=1.0, decay=9).noise(dur=.03, vol=.4, hi=.5, decay=80),
    'mallet': lambda: S(.4, 21).tone(620, 380, vol=.7, decay=24, wave='tri').noise(dur=.03, vol=.5, hi=.6, decay=90),
    'pull': lambda: S(.35, 22).noise(vol=.5, hi=.3, lo=.05, decay=9, attack=.05).tone(200, 520, dur=.18, vol=.5, decay=6),
    'pickup': lambda: S(.35).tone(784, dur=.1, vol=.4, decay=12, wave='tri').tone(1175, t0=.08, vol=.4, decay=14, wave='tri'),
    'checkpoint': lambda: S(.6).bell(1175, vol=.4, decay=7).bell(1568, t0=.08, vol=.35, decay=6),
    'count': lambda: S(.2).tone(587, vol=.5, decay=14, wave='sq'),
    'start': lambda: S(.7).tone(1175, vol=.5, decay=4, wave='sq'),
    'spark': lambda: S(.35, 23).noise(vol=.7, hi=.98, lo=.5, decay=14).tone(2400, 900, dur=.1, vol=.2, decay=30, wave='saw'),
    'place': lambda: S(.25, 24).tone(260, 130, vol=.7, decay=26).noise(dur=.04, vol=.4, hi=.4, decay=60),
}
LOOPS = ('engine', 'siren', 'train')


def write_all(folder):
    import os
    out = []
    for k in SFX:
        p = os.path.join(folder, 'S_%s.wav' % k)
        SFX[k]().write(p)
        out.append((k, p))
    return out
