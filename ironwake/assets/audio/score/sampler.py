"""PIER SEVEN - sampled instruments through libfluidsynth (offline, sample-accurate, both soundfonts)."""
import ctypes as C
import ctypes.util
import numpy as np
from dsp import SR, F

SF = {'F': '/usr/share/sounds/sf2/FluidR3_GM.sf2', 'M': '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'}
_syn = None
_ids = {}


def _lib():
    l = C.CDLL(ctypes.util.find_library('fluidsynth') or 'libfluidsynth.so.3')
    for n in ('new_fluid_settings', 'new_fluid_synth'): getattr(l, n).restype = C.c_void_p
    l.new_fluid_synth.argtypes = [C.c_void_p]
    l.fluid_settings_setnum.argtypes = [C.c_void_p, C.c_char_p, C.c_double]
    l.fluid_settings_setint.argtypes = [C.c_void_p, C.c_char_p, C.c_int]
    l.fluid_synth_sfload.argtypes = [C.c_void_p, C.c_char_p, C.c_int]
    for n, k in (('noteon', 3), ('noteoff', 2), ('cc', 3), ('pitch_bend', 2), ('pitch_wheel_sens', 2), ('program_select', 4), ('all_sounds_off', 1)):
        getattr(l, 'fluid_synth_' + n).argtypes = [C.c_void_p] + [C.c_int] * k
    l.fluid_synth_system_reset.argtypes = [C.c_void_p]
    l.fluid_synth_write_float.argtypes = [C.c_void_p, C.c_int, C.c_void_p, C.c_int, C.c_int, C.c_void_p, C.c_int, C.c_int]
    l.fluid_set_log_function.argtypes = [C.c_int, C.c_void_p, C.c_void_p]
    for lv in (1, 2, 3, 4): l.fluid_set_log_function(lv, None, None)
    return l


def _open():
    global _syn, L
    if _syn: return
    L = _lib()
    st = L.new_fluid_settings()
    L.fluid_settings_setnum(st, b'synth.sample-rate', float(SR)); L.fluid_settings_setnum(st, b'synth.gain', 0.35)
    for k, v in ((b'synth.reverb.active', 0), (b'synth.chorus.active', 0), (b'synth.midi-channels', 64), (b'synth.polyphony', 2048), (b'synth.dynamic-sample-loading', 1)):
        L.fluid_settings_setint(st, k, v)
    _syn = L.new_fluid_synth(st)
    for k, p in SF.items():
        _ids[k] = L.fluid_synth_sfload(_syn, p.encode(), 0)
        if _ids[k] < 0: raise RuntimeError('cannot load ' + p)


_cal = {}


def _flush():
    """Silence the synth and run its release tails out (they used to click 0.6 s before the loop end)."""
    b = np.zeros((2, SR // 4), F)
    L.fluid_synth_system_reset(_syn)
    L.fluid_synth_write_float(_syn, b.shape[1], b[0].ctypes.data, 0, 1, b[1].ctypes.data, 0, 1)


def _calib(sf, bank, prog, pitch):
    """CC7 that brings a preset to a common loudness (presets differ by up to 20 dB)."""
    k = (sf, bank, prog, pitch)
    if k not in _cal:
        from dsp import kweight
        L.fluid_synth_system_reset(_syn); L.fluid_synth_program_select(_syn, 0, _ids[sf], bank, prog)
        L.fluid_synth_cc(_syn, 0, 7, 127); L.fluid_synth_cc(_syn, 0, 11, 127); L.fluid_synth_cc(_syn, 0, 2, 100)
        L.fluid_synth_noteon(_syn, 0, pitch, 100)
        n = SR; b = np.zeros((2, n), F)
        L.fluid_synth_write_float(_syn, n, b[0].ctypes.data, 0, 1, b[1].ctypes.data, 0, 1)
        L.fluid_synth_all_sounds_off(_syn, 0); _flush()
        x = np.sqrt((kweight(b, False) ** 2).sum(0)); rms = np.sqrt(np.mean(np.sort(x)[-n // 3:] ** 2)) + 1e-9
        _cal[k] = float(np.clip((0.02 / rms) ** 0.5, 0.05, 1.0))
    return _cal[k]


def render(notes, layers, spb, N, loop=True, cc=None, seed=1, human=0.007, vhuman=0.06, gate=0.95, legato=0.0, tail=4.0):
    """One orchestral line. notes [(beat, dur, pitch, vel 0..1)];
    layers: [dict(sf, bank, prog, tr=0, cents=0, delay=0, pan=0, vel=1, expr=False, gain=1)].
    cc: f(beats array) -> 0..1 expression. Expression presets (bank 17+) are driven through CC2,
    plain presets through CC11. Returns a (2, N) buffer; loops fold their release tail onto the start."""
    _open()
    if not notes: return np.zeros((2, N), F)
    rg = np.random.default_rng(seed)
    PRE = int(0.6 * SR)
    ev = []
    dur_s = N / SR
    mid = int(np.median([n[2] for n in notes]))
    cal = [_calib(l['sf'], l['bank'], l['prog'], int(np.clip(mid + l.get('tr', 0), 24, 96))) for l in layers]
    _flush()
    ch = 0
    base = [(rg.normal(0, human), rg.normal(0, vhuman)) for _ in notes]
    for ly, cg in zip(layers, cal):
        o = dict(tr=0, cents=0, delay=0.0, pan=0.0, vel=1.0, expr=False, gain=1.0, vib=0.0); o.update(ly)
        chans = (ch, ch + 1); ch += 2
        for c in chans:
            L.fluid_synth_program_select(_syn, c, _ids[o['sf']], o['bank'], o['prog'])
            L.fluid_synth_pitch_wheel_sens(_syn, c, 2)
            L.fluid_synth_cc(_syn, c, 10, int(np.clip(64 + 63 * o['pan'], 0, 127))); L.fluid_synth_cc(_syn, c, 7, int(np.clip(127 * cg * o['gain'] ** 0.5, 1, 127)))
            L.fluid_synth_cc(_syn, c, 91, 0); L.fluid_synth_cc(_syn, c, 93, 0)
            L.fluid_synth_cc(_syn, c, 1, int(127 * o['vib']))
            L.fluid_synth_pitch_bend(_syn, c, int(8192 + o['cents'] / 200 * 8192))
            L.fluid_synth_cc(_syn, c, 11, 127); L.fluid_synth_cc(_syn, c, 2, 100)
        # expression curve + slow pitch drift (players are never locked together)
        ts = np.arange(-0.6, dur_s + tail, 0.03)
        if cc is not None:
            tb = ts / spb; TB = dur_s / spb
            y = np.clip(cc(tb % TB if loop else np.clip(tb, 0, TB)), 0.02, 1)
            num = 2 if o['expr'] else 11; last = -1
            for t, v in zip(ts, y):
                q = int(v * 127)
                if q != last:
                    ev += [(t, 0, c, num, q) for c in chans]; last = q
        ph = rg.uniform(0, 6.28, 2)
        for t in ts[::8]:
            dr = 3.0 * np.sin(0.7 * t + ph[0]) + 2.0 * np.sin(1.9 * t + ph[1])
            ev += [(t, 1, c, int(8192 + (o['cents'] + dr) / 200 * 8192), 0) for c in chans]
        off = rg.normal(0, 0.003)
        busy = {}
        for i, (n, (jt, jv)) in enumerate(zip(notes, base)):
            b, d, p, v = n[:4]
            t = b * spb + o['delay'] + jt + off + rg.normal(0, human * 0.4)
            if not loop: t = max(0.0, t)
            vv = int(np.clip(127 * v * o['vel'] * (1 + jv + rg.normal(0, vhuman * .5)), 1, 127))
            c = chans[i & 1]; k = p + o['tr']
            e = t + max(0.03, d * spb * gate + legato)
            # free the key on this channel first (repeated notes)
            if busy.get((c, k), -9) > t - 0.002: ev.append((t - 0.003, 2, c, k, 0))
            busy[(c, k)] = e
            ev.append((t, 4, c, k, vv, i)); ev.append((e, 3, c, k, i))
    # stale note-offs (superseded by a re-strike) are dropped
    ev.sort(key=lambda e: (e[0], e[1]))
    M = PRE + N + (int(tail * SR) if loop else 0)
    out = np.zeros((2, M), F)
    held = {}
    pos = 0
    tmp = np.zeros((2, M + 64), F)

    def run(to):
        nonlocal pos
        n = to - pos
        if n <= 0: return
        L.fluid_synth_write_float(_syn, n, tmp[0].ctypes.data + pos * 4, 0, 1, tmp[1].ctypes.data + pos * 4, 0, 1)
        pos = to
    for e in ev:
        at = int(e[0] * SR) + PRE
        if at >= M: break
        run(max(pos, at))
        k = e[1]
        if k == 0: L.fluid_synth_cc(_syn, e[2], e[3], e[4])
        elif k == 1: L.fluid_synth_pitch_bend(_syn, e[2], e[3])
        elif k == 2: L.fluid_synth_noteoff(_syn, e[2], e[3])
        elif k == 4: L.fluid_synth_noteon(_syn, e[2], e[3], e[4]); held[(e[2], e[3])] = e[5]
        elif held.get((e[2], e[3])) == e[4]: L.fluid_synth_noteoff(_syn, e[2], e[3])
    run(M)
    for c in range(ch): L.fluid_synth_all_sounds_off(_syn, c)
    out = tmp[:, :M]
    if not loop: return out[:, PRE:PRE + N].copy()
    res = np.zeros((2, N), F)
    i = -PRE
    while i < M - PRE:
        a = i % N; m = min(N - a, M - PRE - i)
        res[:, a:a + m] += out[:, PRE + i:PRE + i + m]; i += m
    return res
