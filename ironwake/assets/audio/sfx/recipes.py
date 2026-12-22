"""assets/audio/sfx/recipes.py - one recipe per IRONWAKE sound (owner: audio designer).

@sound(id, n variants, kbps, ch=1|2, loop=(seconds, crossfade)) registers fn(r, k) -> samples.
r = seeded R (id + variant), k = variant index. build_sfx.py renders, masters and encodes them.

Frequency plan (kept from the first version): sub 25-90 Hz = cannon, blasts, landings; 90-900 Hz =
gun bodies, boosters; 1-4 kHz = cracks, clacks; pure tones only in the 1.5-6 kHz UI band.
Layer order in every weapon: transient / body / mechanical / tail.
"""
from sdk import *   # noqa: F401,F403
import numpy as np

SOUNDS = {}


# Tonal targets: % of energy in 18-70 / 70-250 / 250-900 / 900-3k / 3-7k / 7-20k Hz, and body
# density (dBFS of the loudest 50 ms under a 0 dBFS peak; loops ignore it).
TONE = {
    'rifle': ((9, 33, 25, 18, 10, 5), -9.5), 'rifle_tail': ((8, 36, 32, 18, 5, 1), -10),
    'enemy_gun': ((2, 29, 33, 21, 10, 5), -10.5), 'enemy_laser': ((1, 22, 24, 29, 16, 8), -11),
    'cannon': ((40, 29, 15, 9, 4.5, 2.5), -6.5), 'cannon_tail': ((30, 37, 21, 9.5, 2, .5), -9),
    'missile_launch': ((6, 30, 26, 22, 11, 5), -10), 'blade': ((8, 24, 22, 24, 14, 8), -9.5),
    'blade_hit': ((26, 27, 20, 15, 8, 4), -7.5), 'reload': ((5, 28, 28, 25, 10, 4), -12),
    'impact_metal': ((4, 26, 24, 26, 13, 7), -10.5), 'impact_ground': ((9, 32, 23, 20, 11, 5), -11),
    'whiz': ((1, 11, 16, 36, 26, 10), -13), 'damage_taken': ((30, 32, 22, 11, 4, 1), -9),
    'stagger': ((34, 28, 19, 12, 5, 2), -8),
    'explosion_small': ((25, 33, 20, 12, 6.5, 3.5), -8), 'explosion_large': ((42, 29, 14, 8.5, 4, 2.5), -6.5),
    'qb': ((18, 28, 21, 18, 10, 5), -7.5), 'boost_ignite': ((14, 32, 26, 18, 7, 3), -10), 'ab_start': ((30, 27, 18, 15, 7, 3), -7.5),
    'jump': ((18, 31, 23, 17, 8, 3), -10), 'land': ((40, 30, 15, 9, 4, 2), -8),
    'footstep': ((30, 34, 18, 11, 5, 2), -10), 'footstep_steel': ((26, 34, 24, 11, 4, 1), -10),
    'en_depleted': ((8, 26, 32, 25, 7, 2), -11), 'repair': ((8, 24, 26, 26, 11, 5), -12),
    'act_title': ((46, 28, 14, 7.5, 3, 1.5), -8), 'boss_stinger': ((40, 28, 17, 10, 4, 1), -8),
    'mission_complete': ((38, 30, 21, 8, 2.5, .5), -9), 'mission_failed': ((38, 33, 19, 7.5, 2, .5), -9),
    'checkpoint': ((6, 24, 32, 29, 8, 1), -12),
    'thunder_near': ((34, 31, 18, 11, 4, 2), -7.5), 'thunder_far': ((48, 40, 11, 1, .01, .01), -10),
    'slag_warn': ((18, 25, 30, 14, 9, 4), -10), 'slag_erupt': ((32, 27, 17, 13, 7, 4), -7.5),
    'power_down': ((26, 36, 22, 11, 4, 1), -9.5),
    'steel_collapse': ((36, 28, 19, 11, 4.5, 1.5), -8),
    'heavy_stomp': ((52, 27, 12, 6, 2, 1), -7), 'mortar_launch': ((38, 33, 17, 8, 3, 1), -7.5),
    'shield_break': ((28, 24, 18, 15, 9, 6), -7.5), 'heavy_ram': ((38, 27, 19, 10, 4.5, 1.5), -7),
    'heavy_rotary': ((10, 38, 26, 15, 7.5, 3.5), -9), 'rotary_tail': ((14, 40, 28, 15, 3, .1), -11),
    'heavy_intro': ((26, 38, 25, 9, 1.7, .3), -9), 'heavy_death': ((42, 29, 15, 8.5, 3.5, 2), -6.5),
    'boss_death': ((40, 28, 15, 10, 4.5, 2.5), -6.5),
    'amb_dusk': ((14, 30, 32, 18, 5, 1), 0), 'amb_storm': ((8, 26, 36, 19, 7, 4), 0),
    'amb_night': ((22, 42, 24, 10, 1.8, .2), 0), 'amb_furnace': ((24, 33, 24, 13, 4.5, 1.5), 0),
    'boost_loop': ((9, 33, 33, 17, 6, 2), 0), 'ab_loop': ((17, 32, 27, 16, 6, 2), 0), 'heavy_engine': ((38, 36, 19, 6, .9, .1), 0),
}


def sound(id, n=1, kbps=56, ch=1, loop=None, thr=-56, lo=22, peak=-1.5):
    def deco(fn):
        tone, push = TONE.get(id, (None, None))
        SOUNDS[id] = dict(n=n, kbps=kbps, ch=ch, loop=loop, fn=fn, thr=thr, lo=lo, peak=peak, tone=tone, push=push)
        return fn
    return deco


# ------------------------------------------------------------------ shared building blocks
def blast_noise(r, sec, f0, f1, tau_f, tau_a, slope=-3, depth=0.45, rate=60, skew=0.4, lo=60, att=0.0003):
    """Expanding gas: turbulent noise whose top end collapses from f0 to f1 (time constant tau_f)."""
    x = turb(r, sec, slope, depth, rate, skew)
    t = tt(sec)
    x = np.tanh(hp(x, lo) * 0.8)                          # dense pressure noise, not spiky hiss
    x = svf(x, f1 + (f0 - f1) * np.exp(-t / tau_f), 0.6)
    return norm(x * exp_env(sec, tau_a, att))


def crack(r, ms, bounce=0.0021, g=0.5, sec=0.03):
    """Supersonic / muzzle shock: N-wave, its ground reflection, and a hair of spray."""
    x = buf(sec)
    add(x, nwave(ms, 1.1))
    add(x, lp(nwave(ms * 1.5, 1.0), 6500, 1), bounce, g)
    add(x, lp(nwave(ms * 1.8, 1.0), 4000, 1), bounce * 2.7, -g * 0.4)
    add(x, r.n(N(0.005)) * np.exp(-tt(0.005) / 0.0011) * 0.22)
    return norm(x)


def clack(r, f0, t60=0.09, ms=0.25, sec=None, grit=0.5, chatter=0):
    """Machined-steel latch / bolt: short stiff part + a body knock."""
    sec = sec or t60 * 1.6 + 0.02
    x = strike(r, sec, 'beam', f0, 9, t60, ms, grit, chatter, 4200, -1.5)
    add(x, norm(bp(contact(r, ms * 3, 0.2), f0 * 0.25, f0 * 0.8, 1)), 0, 0.45)
    return norm(x)


def servo(r, sec, f0, f1, g=1.0):
    """Electric actuator: gear-mesh harmonics on a gliding shaft, grain and load wobble."""
    t = tt(sec)
    u = np.clip(t / sec, 0, 1)
    f = f0 + (f1 - f0) * np.sin(np.pi * u) ** 0.7
    f = f * (1 + 0.006 * smooth(r, sec, 60))
    ph = TAU * np.cumsum(f) / SR
    x = sum(a * np.sin(ph * m + r.u(0, 6)) for m, a in ((1, .6), (2, .45), (3.01, .5), (5.02, .28), (7.03, .16)))
    x = x * (0.75 + 0.25 * smooth(r, sec, 80)) + bp(noise(r, sec), 1500, 6000, 1) * 0.15
    return norm(x * np.sin(np.pi * u) ** 1.5) * g


def hydraulic(r, sec, f=2600, tau=0.12):
    """Pressure bleed: valve crack then a narrowing hiss."""
    t = tt(sec)
    x = noise(r, sec, 0.5) * np.exp(0.25 * smooth(r, sec, 70))
    x = svf(x, f * (0.6 + 0.9 * np.exp(-t / (tau * 0.8))), 1.3, 'bp') * exp_env(sec, tau, 0.006)
    return norm(hp(x, 500))


def tail_mix(r, dry, sec, yard=0.25, canyon=0.2, f=0.0, pre=1.0):
    """Mono tail bed: close yard + far canyon returns of the dry shot."""
    x = buf(sec)
    add(x, dry)
    src = dry[:N(0.35)]
    w1 = norm(conv(src, ir_yard(r), sec)) if len(src) else 0
    d = np.concatenate([src, np.zeros(max(0, N(sec) - len(src)))])
    w1 = norm(conv(d, ir_yard(r)))
    w2 = norm(conv(d, ir_canyon(r, min(3.0, max(1.2, sec)), 1)))
    return x + w1 * yard + lp(w2, 5200, 1) * canyon


def res_steel(r, sec, f0, tau, g_noise=1.0, n=40, t60=1.2):
    """Stressed / torn sheet steel: noise-driven mode bank whose modes glide (groan, shriek)."""
    e = noise(r, sec, -1) * np.exp(1.0 * smooth(r, sec, 24)) * exp_env(sec, tau, 0.004)
    return norm(modal(r, sec, plate_modes(r, f0, n, 1.7, 0.05, 7000), e * 0.02 * g_noise, t60, 1400, -2.0))


def groan(r, sec, f0=62, f1=95, pulses=26):
    """Stick-slip structure groan: irregular slip pulses through big-girder modes."""
    n = N(sec)
    e = np.zeros(n)
    t = 0.0
    while t < sec:
        u = t / sec
        i = int(t * SR)
        m = min(n - i, N(0.003))
        e[i:i + m] += np.hanning(2 * m)[m:] * r.u(0.4, 1.2) * np.sin(np.pi * min(1, u * 1.1 + 0.05)) ** 0.6
        rate = pulses * (1 + 0.8 * np.sin(TAU * u * 0.9 + 0.6)) * np.exp(0.18 * r.n(1)[0])
        t += 1 / max(6, rate)
    e += r.n(n) * 0.02 * np.abs(lp(e, 40))
    m = np.concatenate([beam_modes(r, f0, 12), plate_modes(r, f1 * 2.1, 30, 1.6, 0.05, 4500)])
    return norm(modal(r, sec, np.sort(m), e, 0.6, 900, -2.2, split=0.004))


def embers(r, sec, rate, tau, f=(1800, 9000)):
    t = tt(sec)
    return norm(crackle(r, sec, rate * np.exp(-t / tau), 0.0009, f) * np.exp(-t / (2 * tau)) * release(len(t)))


def bell(sec, f, parts, tau, r=None, drift=0.0):
    t = tt(sec)
    x = 0
    for m, a, d in parts:
        x = x + a * np.sin(TAU * f * m * t + (r.u(0, 6.28) if r else 0)) * np.exp(-t / (tau * d))
    return x


# ================================================================== WEAPONS
@sound('rifle', 4, 44, thr=-50)
def _(r, k):
    # 90 mm-class assault rifle on a 10 m rig: hard crack, chest-high punch, heavy bolt, short yard
    T = 1.0
    x = buf(T)
    add(x, crack(r, r.u(0.42, 0.55), 0.0017), 0, 1.0)
    add(x, blast_noise(r, 0.35, 11000, 700, 0.016, 0.034, -2, 0.4, 120, 0.7, 120), 0.0002, 0.95)
    add(x, blast_noise(r, 0.4, 2400, 260, 0.05, 0.075, -4, 0.4, 50, 0.3, 70), 0.0008, 0.7)
    add(x, thump(0.32, 210, r.u(56, 64), 0.018, 0.075, 0.0008, 2.2), 0.0006, 0.95)
    x = transient(sat(x, 2.1, 0.12), 3.0, 0)
    tb = r.u(0.036, 0.046)
    add(x, clack(r, r.u(1350, 1600), 0.05, 0.16), tb, 0.26)
    add(x, clack(r, r.u(820, 980), 0.07, 0.3), tb + r.u(0.028, 0.036), 0.3)
    add(x, strike(r, 0.3, 'plate', r.u(270, 330), 30, 0.22, 0.5), 0.002, 0.16)
    x = tail_mix(r, x, T, 0.24, 0.13)
    return squash(x, -14, 2.5, 0.002, 0.08, 3)


@sound('rifle_tail', 2, 48, 2, thr=-52)
def _(r, k):
    # the pier answering the last round of a burst (2D stereo layer, own rifle only)
    s = buf(0.5)
    add(s, crack(r, 0.6), 0, 0.7)
    add(s, blast_noise(r, 0.4, 5000, 350, 0.03, 0.06, -3), 0, 1)
    add(s, thump(0.3, 160, 58, 0.02, 0.07), 0, 0.8)
    y = conv(np.concatenate([s, np.zeros(N(2.1))]), ir_canyon(r, 2.6, 2))
    return eq(y, ('lo', 70, -5), (300, 2, 2), ('hi', 6000, -3))


@sound('enemy_gun', 4, 40, thr=-50)
def _(r, k):
    # smaller bore autocannon: drier, nasal, clattering; clearly not the player's rifle
    T = 0.85
    x = buf(T)
    add(x, crack(r, r.u(0.28, 0.36), 0.0026, 0.6), 0, 0.9)
    add(x, blast_noise(r, 0.25, 8000, 900, 0.011, 0.026, -1, 0.5, 140, 0.8, 220), 0.0002, 1)
    add(x, thump(0.2, 260, r.u(92, 108), 0.012, 0.042, 0.0006, 2), 0.0004, 0.7)
    add(x, norm(bp(noise(r, 0.12), 700, 1300, 1) * exp_env(0.12, 0.02)), 0.001, 0.45)
    x = transient(sat(x, 2.4, 0.18), 2.5, 0)
    add(x, clack(r, r.u(1900, 2300), 0.045, 0.14, chatter=2), r.u(0.022, 0.03), 0.3)
    x = tail_mix(r, x, T, 0.28, 0.16)
    return squash(x, -14, 2.2, 0.002, 0.07, 2)


def far_shot(r, T, heavy):
    # gun heard from > 120 m: the crack is a dull tap, the ground wave and echoes carry it
    s = buf(0.5)
    add(s, nwave(1.6 if not heavy else 4.5, 0.9), 0, 0.7)
    add(s, blast_noise(r, 0.45, 1500, 240, 0.05, 0.08 if not heavy else 0.16, -4), 0, 0.8)
    add(s, thump(0.45, 130, 52 if not heavy else 38, 0.03, 0.09 if not heavy else 0.17), 0.001, 0.9)
    d = np.concatenate([s, np.zeros(N(T - 0.5))])
    w = norm(conv(d, ir_canyon(r, T, 1)))
    return lp(d * 0.75 + w * 0.8, 1900, 1)


@sound('enemy_gun_far', 2, 24, thr=-48)
def _(r, k):
    return far_shot(r, 1.5, False)


@sound('enemy_laser', 3, 44)
def _(r, k):
    # pulse carbine: capacitor crack, ionised air tearing, falling plasma ring
    T = 0.55
    t = tt(T)
    x = buf(T)
    add(x, crack(r, 0.16, 0.0009, 0.4), 0, 0.9)
    f = 420 + 2900 * np.exp(-t / 0.035)
    z = svf(turb(r, T, 0, 0.6, 200, 0.3), f * r.cents(120), 3.2, 'bp') * exp_env(T, 0.05, 0.0006)
    add(x, norm(z), 0, 0.85)
    ph = TAU * np.cumsum((260 + 1500 * np.exp(-t / 0.028)) * r.cents(60)) / SR
    fmz = np.sin(ph + 2.6 * np.exp(-t / 0.05) * np.sin(ph * 1.47 + 0.4 * smooth(r, T, 300))) * exp_env(T, 0.045, 0.0008)
    add(x, fmz, 0, 0.42)
    a = arc(r, 0.3, 320 * np.exp(-tt(0.3) / 0.2) + 60, 0.5) * exp_env(0.3, 0.07)
    add(x, norm(a), 0.004, 0.4)
    add(x, thump(0.16, 190, 85, 0.015, 0.035), 0, 0.5)
    return tail_mix(r, sat(x, 1.7, 0.1), T, 0.22, 0.12)


@sound('cannon', 3, 40, thr=-54, lo=19)
def _(r, k):
    # HC-90 SLEDGE: the biggest thing the player owns. Shock front, 35-60 Hz pressure slam that
    # blooms after the crack, breech + recoil sled + casing, ground rolling away
    T = 3.0
    t = tt(T)
    x = buf(T)
    add(x, crack(r, 1.15, 0.0031, 0.7, 0.05), 0, 1.0)
    add(x, blast_noise(r, 1.2, 12000, 420, 0.075, 0.15, -2.5, 0.5, 60, 0.9, 80), 0.0002, 1.0)
    add(x, blast_noise(r, 1.6, 1100, 110, 0.14, 0.24, -5, 0.6, 22, 0.8, 35), 0.002, 0.85)
    sub = thump(1.5, 118, r.u(36, 39), 0.055, 0.33, 0.004, 2.6)
    add(x, sub, 0.0015, 1.25)
    add(x, thump(0.9, 74, 52, 0.05, 0.17, 0.003, 2.0, 0.6), 0.02, 0.5)
    x = sat(x * 1.15, 1.9, 0.1)
    # rolling pressure after the shot
    roll = lp(turb(r, T, -6, 0.7, 7), 120) * pts(T, (0, 0), (0.08, 0.2), (0.32, 1), (0.9, 0.45), (3.0, 0))
    add(x, norm(hp(roll, 26)), 0, 0.42)
    # mechanical: barrel ring, sled slams home, breech opens, casing drops
    add(x, strike(r, 1.1, 'beam', r.u(92, 104), 16, 0.9, 1.2, 0.3, 0, 1200, -2.5), 0.004, 0.24)
    ts = 0.21 + r.u(0, 0.02)
    add(x, strike(r, 0.7, 'plate', 118, 60, 0.42, 0.9, 0.6, 2, 1800, -2.5), ts, 0.34)
    add(x, thump(0.25, 120, 58, 0.02, 0.05), ts, 0.3)
    add(x, clack(r, 640, 0.16, 0.4, chatter=2), ts + 0.19, 0.2)
    add(x, hydraulic(r, 0.6, 1900, 0.16), ts + 0.2, 0.035)
    cs = grains(r, 1.0, 5, 0.0, 0.6, lambda q, u: strike(q, 0.4, 'beam', 1250 * q.cents(90), 8, 0.32, 0.2, 0.2, 1, 5000, -2), 1.1, (0.5, 1))
    add(x, norm(cs), ts + 0.42, 0.085)
    x = tail_mix(r, x, T, 0.24, 0.42)
    return squash(x, -13, 2.6, 0.006, 0.22, 4)


@sound('cannon_tail', 1, 44, 2, thr=-54)
def _(r, k):
    # 2D stereo canyon for the player's own cannon: slaps left and right, then the whole port rumbles
    s = buf(1.0)
    add(s, crack(r, 1.6, 0.004, 0.6, 0.06), 0, 0.8)
    add(s, blast_noise(r, 0.8, 4200, 220, 0.06, 0.12, -4), 0, 1)
    add(s, thump(0.9, 100, 38, 0.05, 0.22, 0.004, 2.2), 0, 1)
    T = 4.6
    y = conv(np.concatenate([s, np.zeros(N(T - 1.0))]), ir_canyon(r, 4.4, 2, 1.25))
    y = norm(y)
    for c in range(2):
        rum = hp(lp(turb(r, T, -5, 0.8, 5), 210), 30) * pts(T, (0, 0), (0.35, 0.6), (1.0, 1), (2.6, 0.4), (T, 0))
        y[:, c] += norm(rum) * 0.32
        y[:, c] += norm(grains(r, T, 16, 0.9, 3.4, lambda q, u: lp(scrap(q, u, (130, 700), (0.2, 0.7)), 1600), 1.0, (0.1, 0.6))) * 0.07
    return eq(y, (45, 2, 1), ('hi', 5000, -4))


@sound('missile_launch', 3, 40, thr=-50)
def _(r, k):
    T = 1.25
    t = tt(T)
    x = buf(T)
    add(x, clack(r, r.u(620, 760), 0.1, 0.3), 0, 0.5)                      # tube cap
    add(x, thump(0.22, 230, 78, 0.02, 0.05), 0.002, 0.8)
    add(x, blast_noise(r, 0.2, 7000, 700, 0.015, 0.03, -1), 0.003, 0.7)    # ejection charge
    tm = 0.035
    m = turb(r, T, -2.5, 0.55, 90, 1.0)                                      # motor: crackling jet, leaving
    d = 1.12 - 0.42 * np.clip(t / 0.9, 0, 1)
    m = doppler(np.concatenate([m, m]), d)[:len(m)]
    m = svf(m, 900 + 6800 * np.exp(-t / 0.22), 0.7) * pts(T, (0, 0), (0.03, 1), (0.16, 0.8), (0.5, 0.3), (T, 0))
    add(x, norm(hp(m, 130)), tm, 0.85)
    w = svf(noise(r, T), (2600 * np.exp(-t / 0.35) + 500), 4, 'bp') * pts(T, (0, 0), (0.05, 1), (0.6, 0.12), (T, 0))
    add(x, norm(w), tm, 0.26)
    return tail_mix(r, sat(x, 1.8, 0.1), T, 0.2, 0.16)


def tear(r, T, k):
    # plasma blade: contactor clack, arc ignition, then the air is ripped open along the swing
    t = tt(T)
    x = buf(T)
    add(x, crack(r, 0.3, 0.0012, 0.5), 0, 0.8)
    add(x, thump(0.4, 170, 54, 0.05, 0.11, 0.002, 2.2), 0.004, 0.8)
    sw = pts(T, (0, 0.35), (0.05, 0.75), (0.16, 1), (0.34, 0.5), (0.6, 0.14), (T, 0))
    rate = pts(T, (0, 90), (0.14, 210), (0.4, 120), (T, 55))
    a = arc(r, T, rate, 0.3, (500, 11000), (360, 940, 2140), 0.7)
    add(x, norm(a * sw), 0, 1.0)
    c = pts(T, (0, 900), (0.15, 3600), (0.42, 700), (T, 300), curve='exp')
    rip = svf(turb(r, T, -1, 0.8, 160, 1.2), c, 1.1, 'bp') * sw
    add(x, norm(rip), 0, 0.9)
    lowrip = svf(turb(r, T, -4, 0.7, 60, 0.8), c * 0.22, 0.9, 'bp') * sw
    add(x, norm(lowrip), 0, 0.6)
    b = pts(T, (0, 98), (0.15, 122), (0.45, 80), (T, 60))
    ph = TAU * np.cumsum(b * (1 + 0.01 * smooth(r, T, 40))) / SR
    hum = np.tanh(3 * (np.sin(ph) + 0.6 * np.sin(2 * ph + 1) + 0.4 * np.sin(3.01 * ph))) * sw
    add(x, hum, 0, 0.26)
    return x


@sound('blade', 3, 48)
def _(r, k):
    x = sat(tear(r, 1.05, k), 1.9, 0.12)
    x = eq(x, (3200, -2, 1.5), (180, 2, 1.5))
    return tail_mix(r, squash(x, -16, 2.5, 0.003, 0.09, 3), 1.05, 0.18, 0.16)


@sound('blade_hit', 3, 44, lo=19)
def _(r, k):
    # plasma through armour: slam, sheet steel shrieks open, sparks and slag spit
    T = 1.6
    x = buf(T)
    add(x, crack(r, 0.7, 0.002, 0.7), 0, 0.9)
    add(x, thump(0.7, 150, 41, 0.045, 0.16, 0.002, 2.6), 0.001, 1.15)
    add(x, strike(r, 1.4, 'plate', r.u(104, 122), 90, 0.9, 0.5, 0.9, 3, 2400, -1.8), 0.001, 0.8)
    add(x, res_steel(r, 0.9, r.u(210, 260), 0.18, 1, 46, 0.4), 0.006, 0.6)
    a = arc(r, 0.8, pts(0.8, (0, 260), (0.8, 70)), 0.45) * exp_env(0.8, 0.16)
    add(x, norm(a), 0.003, 0.65)
    add(x, blast_noise(r, 0.6, 9000, 900, 0.05, 0.09, -1, 0.6, 120, 1), 0.001, 0.6)
    add(x, embers(r, 1.3, 900, 0.3), 0.04, 0.24)
    x = sat(x, 1.9, 0.1)
    add(x, norm(grains(r, 1.0, 7, 0.1, 0.8, scrap)), 0.15, 0.17)
    return squash(tail_mix(r, x, T, 0.22, 0.24), -14, 2.4, 0.004, 0.14, 3)


@sound('reload', 2, 40)
def _(r, k):
    T = 1.0
    x = buf(T)
    j = lambda: r.u(-0.008, 0.008)
    add(x, clack(r, 1500, 0.05, 0.16), 0.0, 0.55)
    add(x, norm(bp(noise(r, 0.16), 900, 3400, 1) * pts(0.16, (0, 0.2), (0.1, 1), (0.16, 0))), 0.05 + j(), 0.2)
    add(x, strike(r, 0.4, 'plate', 330, 34, 0.22, 0.45, 0.6, 1), 0.2 + j(), 0.7)           # magazine out
    add(x, thump(0.12, 170, 85, 0.01, 0.028), 0.2, 0.4)
    add(x, servo(r, 0.24, 300, 720), 0.24, 0.13)
    add(x, strike(r, 0.5, 'plate', 210, 44, 0.3, 0.6, 0.6, 2), 0.47 + j(), 1.0)            # new one seats
    add(x, thump(0.18, 150, 66, 0.012, 0.04), 0.47, 0.7)
    add(x, clack(r, 1150, 0.06, 0.2), 0.6 + j(), 0.6)
    add(x, clack(r, 820, 0.09, 0.3, chatter=1), 0.69 + j(), 0.85)                          # bolt home
    return tail_mix(r, sat(x, 1.4), T, 0.2, 0.05)


# ================================================================== IMPACTS / EXPLOSIONS
@sound('impact_metal', 5, 40, thr=-48)
def _(r, k):
    T = 0.6
    x = buf(T)
    add(x, crack(r, 0.14, 0.0006, 0.3, 0.012), 0, 0.8)
    f = [260, 340, 420, 300, 520][k] * r.cents(80)
    add(x, strike(r, T, 'plate', f, 60, [0.3, 0.2, 0.26, 0.42, 0.16][k], 0.12, 1.0, k % 2, 3600, -0.8), 0, 0.85)
    add(x, thump(0.14, 240, 95, 0.01, 0.03), 0, 0.75)
    add(x, norm(bp(noise(r, 0.1), 2500, 9000, 1) * exp_env(0.1, 0.01)), 0, 0.5)
    add(x, embers(r, 0.35, 500, 0.08), 0.008, 0.14)
    return tail_mix(r, sat(x, 1.9, 0.1), T, 0.15, 0.06)


@sound('impact_ground', 4, 36, thr=-46)
def _(r, k):
    T = 0.65
    x = buf(T)
    add(x, crack(r, 0.2, 0.0008, 0.3, 0.012), 0, 0.5)
    add(x, blast_noise(r, 0.2, 6000, 500, 0.012, 0.028, -2, 0.5, 90, 0.5, 90), 0, 0.9)
    add(x, thump(0.18, 180, 68, 0.014, 0.04), 0, 0.85)
    dust = bp(turb(r, 0.4, -2, 0.7, 50), 500, 4200, 1) * exp_env(0.4, 0.07, 0.01)
    add(x, norm(dust), 0.004, 0.32)
    add(x, norm(grains(r, 0.6, 22, 0.03, 0.42, chip, 1.4)), 0, 0.3)
    return tail_mix(r, sat(x, 1.7), T, 0.16, 0.05)


@sound('ricochet', 4, 36, thr=-46)
def _(r, k):
    # tumbling slug: the pitch falls as it leaves, amplitude flutters at the tumble rate
    T = 0.95
    t = tt(T)
    x = buf(T)
    add(x, strike(r, 0.2, 'plate', 700 * r.cents(200), 30, 0.09, 0.08, 1), 0, 0.8)
    add(x, crack(r, 0.1, 0.0005, 0.3, 0.01), 0, 0.5)
    f0, f1 = r.u(2300, 3600), r.u(700, 1200)
    tau = r.u(0.16, 0.3)
    f = f1 + (f0 - f1) * np.exp(-t / tau)
    tum = r.u(38, 70) * (0.6 + 0.4 * np.exp(-t / 0.3))
    ph = TAU * np.cumsum(tum) / SR
    fl = 0.55 + 0.45 * np.sin(ph) * np.sin(ph * 0.37 + 1)
    f = f * (1 + 0.045 * np.sin(ph) + 0.01 * smooth(r, T, 80))
    p = TAU * np.cumsum(f) / SR
    tone = np.sin(p) + 0.45 * np.sin(p * 2.02 + 1) + 0.2 * np.sin(p * 3.05)
    wh = tone * 0.5 + svf(noise(r, T), f, 9, 'bp') * 1.3
    add(x, norm(wh * fl * pts(T, (0, 0), (0.012, 1), (0.25, 0.4), (0.6, 0.1), (T, 0))), 0.004, 0.62)
    return tail_mix(r, x, T, 0.14, 0.2)


@sound('whiz', 4, 40, thr=-46)
def _(r, k):
    # round passing within metres: Mach snap, then torn air dropping in pitch
    T = 0.45
    t = tt(T)
    x = buf(T)
    add(x, nwave(r.u(0.18, 0.28), 1.0), 0.002, 1.0)
    add(x, lp(nwave(0.4), 5000, 1), 0.002 + r.u(0.004, 0.009), -0.4)
    f = r.u(3000, 4200) * np.exp(-t / 0.09) + 620
    z = svf(turb(r, T, -0.5, 0.5, 180), f, 1.6, 'bp') * pts(T, (0, 0.25), (0.012, 1), (0.08, 0.5), (0.25, 0.1), (T, 0))
    add(x, norm(z), 0.0, 0.62)
    add(x, thump(0.1, 200, 110, 0.01, 0.018), 0.002, 0.3)
    return tail_mix(r, x, T, 0.12, 0.1)


@sound('damage_taken', 4, 32, thr=-46)
def _(r, k):
    # heard from inside the frame: dull hull slam, resonating plates, rattling internals
    T = 0.8
    x = buf(T)
    add(x, crack(r, 0.5, 0.002, 0.5), 0, 0.6)
    add(x, thump(0.4, 135, r.u(46, 52), 0.03, 0.095, 0.001, 2.6), 0, 1.1)
    add(x, strike(r, T, 'plate', r.u(130, 165), 60, 0.42, 0.6, 0.8, 3, 1500, -2.2), 0, 0.85)
    add(x, blast_noise(r, 0.25, 5000, 500, 0.02, 0.035, -2), 0, 0.6)
    x = sat(x, 2.1, 0.15)
    add(x, norm(grains(r, 0.5, 9, 0.02, 0.4, lambda q, u: clack(q, q.u(900, 2400), 0.04, 0.2))), 0.03, 0.18)
    wet = conv(x, ir_hull(r))
    return norm(x) + norm(wet) * 0.45


@sound('stagger', 2, 36, lo=19)
def _(r, k):
    # balance lost: frame buckles, gyros drop, everything not bolted down shifts
    T = 1.9
    x = buf(T)
    add(x, crack(r, 0.9, 0.003, 0.6), 0, 0.8)
    add(x, thump(0.8, 120, 38, 0.06, 0.2, 0.002, 2.6), 0, 1.1)
    add(x, strike(r, T, 'plate', 82, 90, 0.95, 0.9, 0.8, 4, 1300, -2.0), 0, 0.85)
    add(x, blast_noise(r, 0.6, 4000, 260, 0.05, 0.1, -3), 0, 0.6)
    x = sat(x, 1.9, 0.12)
    add(x, groan(r, 1.3, 70, 110, 34), 0.12, 0.36)
    f = pts(1.2, (0, 640), (1.2, 90), curve='exp')
    ph = TAU * np.cumsum(f) / SR
    spin = (np.sin(ph) + .5 * np.sin(2.01 * ph) + .3 * np.sin(5.03 * ph)) * pts(1.2, (0, 0), (0.05, 1), (1.2, 0))
    add(x, norm(lp(spin, 2600)), 0.08, 0.15)
    add(x, embers(r, 1.0, 500, 0.35), 0.05, 0.16)
    return squash(tail_mix(r, x, T, 0.2, 0.2), -14, 2.2, 0.004, 0.15, 2)


def explosion(r, T, size, parts=1.0):
    """size 0 (missile) .. 1 (magazine). Shock, fireball bloom, sub slam, torn debris, rolling smoke."""
    x = buf(T)
    s = size
    ms = 0.8 + 1.7 * s
    add(x, crack(r, ms, 0.0024 + 0.002 * s, 0.7, 0.05), 0, 1.0)
    if s > 0.5:                                            # secondary detonation: never one clean pop
        add(x, crack(r, ms * 0.7, 0.003, 0.5, 0.05), r.u(0.045, 0.085), 0.5)
    add(x, blast_noise(r, 0.7 + s, 11000, 520 - 220 * s, 0.03 + 0.03 * s, 0.07 + 0.09 * s, -2.5, 0.6, 70, 1.1, 60), 0.0002, 1.0)
    add(x, blast_noise(r, 1.2 + 1.2 * s, 1500, 150 - 50 * s, 0.12 + 0.12 * s, 0.17 + 0.25 * s, -4.5, 0.8, 26, 1.0, 34, 0.004), 0.001, 0.9)
    add(x, blast_noise(r, 1.4 + 1.2 * s, 5200, 480, 0.2 + 0.12 * s, 0.22 + 0.2 * s, -3, 0.7, 30, 1.0, 110, 0.012), 0.004, 0.6)   # burning cloud
    lo = r.u(47, 54) - 17 * s
    add(x, thump(0.8 + 1.2 * s, 125, lo, 0.045 + 0.03 * s, 0.14 + 0.26 * s, 0.003, 2.6), 0.001, 1.05 + 0.25 * s)
    x = sat(x, 1.9 + 0.3 * s, 0.12)
    bloom = turb(r, T, -5, 0.9, 11, 1.2)                  # fireball turbulence rolling upward
    c = pts(T, (0, 1300), (0.25, 700), (T, 130), curve='exp')
    bloom = svf(bloom, c, 0.7) * pts(T, (0, 0), (0.04, 0.6), (0.14 + 0.16 * s, 1), (T * 0.45, 0.33), (T, 0))
    add(x, norm(hp(bloom, 30)), 0, 0.5 + 0.12 * s)
    add(x, embers(r, T, 420 + 300 * s, T * 0.25, (1200, 7000)), 0.05, 0.13)
    if parts:
        add(x, norm(grains(r, T, int(10 + 24 * s), 0.12, T * 0.7, scrap, 1.3)), 0.05, 0.17 * parts)
        add(x, norm(grains(r, T, int(14 + 30 * s), 0.10, T * 0.75, lump, 1.2)), 0.05, 0.2 * parts)
        add(x, norm(grains(r, T, int(40 + 90 * s), 0.08, T * 0.8, chip, 1.4)), 0.05, 0.1 * parts)
    return fade(x, 0.00005, 0.25)


@sound('explosion_small', 4, 34, thr=-50, lo=20)
def _(r, k):
    x = explosion(r, 1.9, 0.12 + 0.05 * k)
    return squash(tail_mix(r, x, 1.9, 0.22, 0.26), -14, 2.4, 0.005, 0.18, 3)


@sound('explosion_large', 3, 36, thr=-54, lo=18)
def _(r, k):
    x = explosion(r, 4.0, 0.8 + 0.1 * k)
    if k == 1:
        add(x, res_steel(r, 1.6, 95, 0.5, 1, 40, 1.2), 0.18, 0.2)
    return squash(tail_mix(r, x, 4.0, 0.2, 0.42), -13, 2.8, 0.008, 0.28, 4)


@sound('explosion_far', 3, 20, thr=-50, lo=20)
def _(r, k):
    # > 150 m: no crack left, a pressure thud and a long roll across the water
    T = 3.4
    s = buf(1.2)
    add(s, lp(nwave(6, 0.9), 900, 1), 0, 0.8)
    add(s, thump(1.1, 85, r.u(34, 40), 0.07, 0.3, 0.008, 2), 0.002, 1)
    add(s, blast_noise(r, 1.1, 700, 120, 0.16, 0.24, -5, 0.8, 16, 0.6, 30, 0.006), 0.002, 0.8)
    d = np.concatenate([s, np.zeros(N(T - 1.2))])
    w = norm(conv(d, ir_canyon(r, T, 1, 1.4)))
    roll = norm(hp(lp(turb(r, T, -5, 0.9, 6), 260), 32) * pts(T, (0, 0), (0.3, 0.8), (0.8, 1), (2.0, 0.35), (T, 0)))
    return lp(d * 0.8 + w * 0.7 + roll * 0.4, 1300, 1)


# ================================================================== MOVEMENT
@sound('qb', 4, 48, thr=-50, lo=20)
def _(r, k):
    # quick boost: valve crack, compressed-gas slam, the airframe complains, jet tears past
    T = 1.0
    t = tt(T)
    x = buf(T)
    add(x, crack(r, 0.75, 0.0022, 0.6), 0, 0.85)
    add(x, thump(0.5, 165, r.u(46, 51), 0.035, 0.12, 0.002, 2.6), 0.0005, 1.05)
    j = turb(r, T, -2.2, 0.55, 110, 1.6)                       # skewed jet noise = afterburner crackle
    fc = pts(T, (0, 5200), (0.03, 7600), (0.12, 3000), (0.35, 800), (T, 260), curve='exp') * r.cents(200)
    j = svf(j, fc, 0.8) * pts(T, (0, 0), (0.004, 1), (0.07, 0.92), (0.17, 0.42), (0.34, 0.07), (T, 0))
    add(x, norm(hp(j, 70)), 0, 1.15)
    lo_ = svf(turb(r, T, -5, 0.6, 40, 0.8), 420, 0.8) * pts(T, (0, 0), (0.008, 1), (0.14, 0.7), (0.4, 0.15), (T, 0))
    add(x, norm(hp(lo_, 45)), 0, 0.7)
    x = sat(x, 2.0, 0.14)
    zf = 1500 * np.exp(-t / 0.2) + 240                          # turbine dumped through the nozzle
    ph = TAU * np.cumsum(zf * r.cents(80)) / SR
    z = (np.sin(ph) + 0.6 * np.sin(ph * 2.03) + 0.4 * np.sin(ph * 3.07)) * pts(T, (0, 0), (0.02, 1), (0.3, 0.2), (0.6, 0))
    add(x, norm(z * (1 + 0.5 * smooth(r, T, 140))), 0.004, 0.13)
    add(x, strike(r, 0.7, 'plate', r.u(140, 190), 60, 0.4, 0.8, 0.9, 3, 1900, -1.6), 0.006, 0.34)   # metal stress
    add(x, res_steel(r, 0.6, r.u(260, 340), 0.12, 1, 36, 0.35), 0.02, 0.22)
    x = squash(x, -13, 2.6, 0.003, 0.09, 3)
    return tail_mix(r, x, T, 0.18, 0.14)


@sound('boost_ignite', 3, 36, thr=-46)
def _(r, k):
    T = 0.8
    x = buf(T)
    add(x, clack(r, 900 * r.cents(100), 0.05, 0.25), 0, 0.3)
    add(x, thump(0.3, 120, 55, 0.03, 0.075, 0.006), 0.012, 0.8)
    j = turb(r, T, -3, 0.6, 70, 0.9)
    j = svf(j, pts(T, (0, 500), (0.06, 4200), (0.3, 1100), (T, 350), curve='exp'), 0.8) * pts(T, (0, 0), (0.035, 1), (0.2, 0.55), (T, 0))
    add(x, norm(hp(j, 80)), 0.008, 1)
    return tail_mix(r, sat(x, 1.6, 0.1), T, 0.15, 0.08)


@sound('ab_start', 2, 44, thr=-52, lo=19)
def _(r, k):
    # assault boost: turbine spool for 0.58 s, a beat of vacuum, then ignition
    T = 2.6
    t = tt(T)
    x = buf(T)
    H = 0.58
    f = pts(T, (0, 95), (H, 760), (H + 0.5, 820), (T, 420), curve='exp') * r.cents(30)
    ph = TAU * np.cumsum(f * (1 + 0.004 * smooth(r, T, 50))) / SR
    tb = sum(a * np.sin(ph * m) for m, a in ((1, .7), (2, .5), (3, .32), (7.02, .3), (11.04, .16)))
    tb = tb * (1 + 0.3 * smooth(r, T, 90)) + svf(noise(r, T), f * 6.5, 8, 'bp') * 0.9
    add(x, norm(tb * pts(T, (0, 0), (0.2, 0.35), (H - 0.03, 1), (H, 0.3), (1.2, 0.2), (T, 0))), 0, 0.42)
    intake = svf(noise(r, T, -1), f * 2.6, 1.4, 'bp') * pts(T, (0, 0), (H - 0.04, 1), (H - 0.005, 0.05), (T, 0)) ** 1.5
    add(x, norm(intake), 0, 0.5)
    y = buf(T - H)
    add(y, crack(r, 1.3, 0.003, 0.7, 0.05), 0, 1)
    add(y, thump(1.2, 130, 37, 0.06, 0.3, 0.003, 2.6), 0, 1.2)
    d = turb(r, T - H, -3, 0.6, 80, 1.8)
    d = svf(d, pts(T - H, (0, 9000), (0.15, 4200), (0.8, 1300), (T - H, 420), curve='exp'), 0.7) * pts(T - H, (0, 0), (0.004, 1), (0.25, 0.72), (1.0, 0.25), (T - H, 0))
    add(y, norm(hp(d, 45)), 0, 1.15)
    y = sat(y, 2.0, 0.12)
    add(y, strike(r, 1.2, 'plate', 96, 80, 0.8, 1.0, 0.9, 4, 1500, -2), 0.004, 0.3)
    add(y, groan(r, 1.1, 80, 120, 40), 0.1, 0.16)
    add(x, squash(tail_mix(r, y, T - H, 0.18, 0.26), -13, 2.6, 0.004, 0.15, 3), H, 0.95)
    return x


@sound('jump', 3, 36, thr=-46)
def _(r, k):
    T = 0.9
    x = buf(T)
    add(x, hydraulic(r, 0.4, 3200, 0.05), 0, 0.35)
    add(x, strike(r, 0.4, 'plate', 170 * r.cents(120), 40, 0.25, 0.6, 0.6, 1, 1800), 0, 0.4)
    add(x, thump(0.4, 130, 52, 0.035, 0.09, 0.002, 2.4), 0.004, 0.9)
    j = svf(turb(r, T, -3, 0.6, 70, 1), pts(T, (0, 1200), (0.05, 5200), (0.35, 900), (T, 300), curve='exp'), 0.8)
    add(x, norm(hp(j, 80) * pts(T, (0, 0), (0.03, 1), (0.25, 0.4), (T, 0))), 0.01, 0.85)
    return tail_mix(r, sat(x, 1.7, 0.1), T, 0.15, 0.08)


@sound('land', 4, 34, thr=-50, lo=18)
def _(r, k):
    # 60 t arriving: ground slam, slab debris, frame ring, dampers bottoming out and bleeding
    T = 1.5
    x = buf(T)
    add(x, crack(r, 1.8, 0.004, 0.4, 0.05), 0, 0.45)
    add(x, thump(0.8, 105, r.u(33, 37), 0.05, 0.2, 0.002, 2.6), 0, 1.2)
    add(x, blast_noise(r, 0.4, 3200, 220, 0.03, 0.055, -4, 0.5, 60, 0.4, 45), 0, 0.8)
    x = sat(x, 1.9, 0.08)
    add(x, strike(r, 1.2, 'plate', r.u(98, 125), 80, 0.65, 0.9, 0.7, 3, 1400, -2.3), 0.003, 0.42)
    add(x, strike(r, 0.6, 'beam', r.u(240, 300), 10, 0.35, 0.5, 0.5, 1), 0.035, 0.2)
    add(x, norm(grains(r, 0.9, 40, 0.01, 0.6, chip, 1.7)), 0, 0.2)
    add(x, norm(grains(r, 0.9, 8, 0.02, 0.5, lump, 1.5)), 0, 0.22)
    add(x, servo(r, 0.4, 210, 130), 0.09, 0.1)
    add(x, hydraulic(r, 0.8, 2100, 0.18), 0.16, 0.13)
    return squash(tail_mix(r, x, T, 0.22, 0.16), -14, 2.2, 0.004, 0.14, 2)


def step(r, T, steel, k):
    x = buf(T)
    heel = 0.0
    toe = r.u(0.06, 0.085)
    add(x, thump(0.5, 100, r.u(39, 46), 0.03, 0.1, 0.002, 2.4), heel, 1.0)
    add(x, blast_noise(r, 0.2, 1800, 220, 0.02, 0.035, -4, 0.4, 60, 0.2, 60), heel, 0.55)
    x = sat(x, 1.7, 0.05)
    if steel:
        add(x, strike(r, T, 'plate', r.u(66, 84), 90, 0.75, 1.1, 0.5, 1, 1000, -2.2), heel, 0.6)
        add(x, strike(r, 0.5, 'plate', r.u(180, 240), 60, 0.3, 0.5, 0.7, 2, 2400, -1.8), toe, 0.34)
    else:
        add(x, norm(grains(r, 0.4, 34, 0.0, 0.2, chip, 1.5)), heel, 0.3)
        add(x, norm(grains(r, 0.3, 20, 0.0, 0.14, chip, 1.3)), toe, 0.26)
        add(x, strike(r, 0.35, 'plate', r.u(210, 280), 40, 0.16, 0.7, 0.5, 1, 1500, -2.4), heel + 0.002, 0.3)
    add(x, thump(0.25, 120, 60, 0.015, 0.05), toe, 0.42)
    add(x, clack(r, r.u(520, 700), 0.07, 0.4, chatter=1), toe + 0.012, 0.13)
    add(x, servo(r, 0.32, 260 * r.cents(150), 420), 0.12, 0.05)
    add(x, hydraulic(r, 0.3, 2700, 0.06), 0.14, 0.06)
    return tail_mix(r, x, T, 0.16, 0.06)


@sound('footstep', 5, 30, thr=-46, lo=20)
def _(r, k):
    return step(r, 0.75, False, k)


@sound('footstep_steel', 4, 32, thr=-46, lo=20)
def _(r, k):
    return step(r, 1.0, True, k)


# ================================================================== COCKPIT / UI
# Dry, precise, centred. Built from tiny relays + clean partials through a cockpit response.
def cockpit(r, x, wet=0.12, T=None):
    y = np.concatenate([x, np.zeros(N(0.12))])
    w = hp(conv(y, ir_hull(r, 0.18, 260)), 400)
    return y + norm(w) * wet * np.max(np.abs(x))


def pip(f, sec, tau, f1=None, harm=0.18, att=0.0015):
    t = tt(sec)
    fr = np.full(len(t), float(f)) if f1 is None else f1 + (f - f1) * np.exp(-t / (sec * 0.18))
    ph = TAU * np.cumsum(fr) / SR
    return (np.sin(ph) + harm * np.sin(2 * ph) + harm * 0.5 * np.sin(3 * ph)) * exp_env(sec, tau, att)


@sound('hit_confirm', 3, 48, thr=-46, lo=60)
def _(r, k):
    x = buf(0.12)
    add(x, crack(r, 0.09, 0.0005, 0.2, 0.008), 0, 0.5)
    add(x, bell(0.12, 2350 * r.cents(25), ((1, 1, 1), (1.503, .5, .6), (2.41, .3, .4)), 0.012, r), 0, 0.6)
    add(x, thump(0.06, 260, 140, 0.006, 0.012), 0, 0.4)
    return cockpit(r, fade(x, 0.0003, 0.03), 0.08)


@sound('kill_confirm', 1, 56, thr=-48, lo=40)
def _(r, k):
    x = buf(0.7)
    add(x, clack(r, 1300, 0.08, 0.15), 0, 0.6)
    add(x, thump(0.25, 150, 62, 0.02, 0.06), 0, 0.7)
    for i, (t0, f) in enumerate(((0.0, 1174.7), (0.085, 1760.0))):
        add(x, bell(0.5, f, ((1, 1, 1), (2.003, .35, .6), (2.76, .3, .35), (5.4, .12, .15)), 0.075, r), t0, 0.42)
    return cockpit(r, x, 0.1)


@sound('lock', 1, 48, thr=-46, lo=80)
def _(r, k):
    x = buf(0.2)
    add(x, pip(1975, 0.05, 0.02), 0, 0.6)
    add(x, pip(2960, 0.12, 0.035), 0.05, 0.7)
    add(x, clack(r, 2600, 0.02, 0.1), 0.05, 0.25)
    return cockpit(r, x, 0.08)


@sound('lock_switch', 1, 48, thr=-46, lo=80)
def _(r, k):
    x = buf(0.12)
    add(x, clack(r, 2300, 0.025, 0.1), 0, 0.5)
    add(x, pip(2637, 0.08, 0.018), 0.004, 0.6)
    return cockpit(r, x, 0.08)


@sound('missile_lock', 1, 48, thr=-46, lo=80)
def _(r, k):
    x = buf(0.12)
    add(x, pip(3136, 0.09, 0.022, None, 0.3), 0, 0.7)
    add(x, clack(r, 3000, 0.015, 0.08), 0, 0.2)
    return cockpit(r, x, 0.06)


@sound('missile_alert', 1, 48, thr=-46, lo=80)
def _(r, k):
    # hard two-tone; square-ish, ring of a small horn. Must cut through everything
    x = buf(0.26)
    for t0, f in ((0, 1480), (0.1, 1865)):
        t = tt(0.09)
        s = np.tanh(2.4 * (np.sin(TAU * f * t) + 0.35 * np.sin(TAU * 2 * f * t + 0.5))) * pts(0.09, (0, 0), (0.003, 1), (0.07, 0.85), (0.09, 0))
        add(x, s, t0, 0.7)
    return cockpit(r, lp(x, 9000, 1), 0.14)


@sound('en_depleted', 1, 56, thr=-48, lo=30)
def _(r, k):
    # bus voltage collapses: breaker slams, generator runs down, two flat warnings
    T = 1.5
    x = buf(T)
    add(x, clack(r, 480, 0.12, 0.4, chatter=2), 0, 0.8)
    add(x, thump(0.4, 120, 48, 0.03, 0.09), 0, 0.8)
    f = pts(T, (0, 520), (1.3, 42), (T, 38), curve='exp')
    ph = TAU * np.cumsum(f) / SR
    g = np.tanh(2 * (np.sin(ph) + 0.6 * np.sin(2 * ph) + 0.45 * np.sin(6.02 * ph))) * pts(T, (0, 0.2), (0.05, 1), (1.0, 0.35), (T, 0))
    add(x, norm(lp(g, 2600)), 0.01, 0.38)
    a = arc(r, 0.4, 95, 0.5) * exp_env(0.4, 0.1)
    add(x, norm(a), 0.005, 0.25)
    for t0 in (0.12, 0.3):
        add(x, pip(988, 0.13, 0.07, 930, 0.5), t0, 0.4)
    return cockpit(r, x, 0.14)


@sound('ap_warning', 1, 48, thr=-46, lo=60)
def _(r, k):
    x = buf(0.62)
    for i in range(3):
        t = tt(0.12)
        s = (np.sin(TAU * 932 * t) + 0.7 * np.sin(TAU * 1108.7 * t) + 0.25 * np.sin(TAU * 1864 * t)) * pts(0.12, (0, 0), (0.004, 1), (0.09, 0.7), (0.12, 0))
        add(x, s, i * 0.17, 0.5)
    return cockpit(r, sat(x, 1.6), 0.14)


@sound('repair', 1, 60, thr=-50, lo=30)
def _(r, k):
    # field repair: nanite canister punched in, pressure, three ratchets, clamps, systems up
    T = 1.7
    x = buf(T)
    add(x, strike(r, 0.4, 'plate', 280, 40, 0.24, 0.4, 0.6, 1), 0, 0.7)
    add(x, thump(0.2, 150, 65, 0.015, 0.05), 0, 0.6)
    add(x, hydraulic(r, 0.6, 3600, 0.14), 0.05, 0.38)
    for i in range(4):
        add(x, clack(r, 1500 + 130 * i, 0.04, 0.14), 0.2 + 0.062 * i, 0.4)
    add(x, strike(r, 0.5, 'plate', 190, 50, 0.3, 0.6, 0.6, 1), 0.52, 0.75)
    for i, f in enumerate((587.3, 880.0, 1174.7)):
        add(x, bell(0.9, f, ((1, 1, 1), (2, .3, .6), (3.01, .12, .4)), 0.2, r) * exp_env(0.9, 9, 0.01), 0.6 + 0.07 * i, 0.22)
    sh = svf(noise(r, 0.8), pts(0.8, (0, 1500), (0.8, 6500), curve='exp'), 5, 'bp') * pts(0.8, (0, 0), (0.5, 1), (0.8, 0))
    add(x, norm(sh), 0.45, 0.12)
    return cockpit(r, x, 0.14)


@sound('alarm', 1, 56, thr=-48, lo=60)
def _(r, k):
    # hostile contact klaxon: three rough horn blasts
    T = 1.55
    x = buf(T)
    for i in range(3):
        d = 0.3
        t = tt(d)
        f = 415 * (1 + 0.25 * (1 - np.exp(-t / 0.03))) * (1 - 0.04 * t / d)
        ph = TAU * np.cumsum(f) / SR
        s = np.tanh(3.0 * (np.sin(ph) + 0.5 * np.sin(1.4983 * ph) + 0.3 * np.sin(2 * ph))) * pts(d, (0, 0), (0.012, 1), (d - 0.05, 0.9), (d, 0))
        s = eq(s, (1250, 8, 1.0), (2600, 4, 0.8), ('lo', 300, -6))
        add(x, s, i * 0.42, 0.5)
    w = norm(conv(x, ir_yard(r)))
    return x + w * 0.16


@sound('objective', 1, 64, thr=-52, lo=30)
def _(r, k):
    # order received: low tuned steel + a clean fourth D-G: both notes fit the keys of all four acts
    T = 2.2
    x = buf(T)
    add(x, thump(0.6, 110, 36.7 * 2, 0.03, 0.18), 0, 0.7)
    add(x, bell(T, 293.7, ((1, 1, 1), (2.0, .4, .7), (2.76, .22, .4), (5.40, .1, .2)), 0.5, r), 0, 0.42)
    add(x, bell(T, 392.0, ((1, 1, 1), (2.0, .3, .7), (2.76, .2, .4)), 0.45, r), 0.11, 0.36)
    add(x, clack(r, 1700, 0.05, 0.12), 0, 0.3)
    w = norm(conv(x, ir_canyon(r, 2.0, 1)))
    return x + w * 0.2


@sound('objective_tick', 1, 48, thr=-46, lo=60)
def _(r, k):
    x = buf(0.16)
    add(x, clack(r, 1900, 0.03, 0.1), 0, 0.5)
    add(x, pip(1174.7, 0.12, 0.03), 0.002, 0.5)
    return cockpit(r, x, 0.08)


@sound('ui_select', 2, 48, thr=-44, lo=100)
def _(r, k):
    x = buf(0.05)
    add(x, clack(r, 2800 * r.cents(40), 0.018, 0.08), 0, 0.6)
    add(x, pip(2093, 0.04, 0.008), 0, 0.25)
    return cockpit(r, x, 0.05)


@sound('ui_confirm', 1, 56, thr=-48, lo=40)
def _(r, k):
    x = buf(0.4)
    add(x, thump(0.12, 180, 80, 0.012, 0.03), 0, 0.6)
    add(x, strike(r, 0.25, 'plate', 520, 26, 0.12, 0.2, 0.4), 0, 0.45)
    add(x, pip(1174.7, 0.16, 0.05), 0.004, 0.35)
    add(x, pip(1760, 0.24, 0.07), 0.07, 0.35)
    return cockpit(r, x, 0.12)


@sound('radio_open', 2, 40, thr=-44, lo=200)
def _(r, k):
    x = buf(0.14)
    add(x, clack(r, 1700, 0.02, 0.1), 0, 0.5)
    add(x, norm(bp(noise(r, 0.12), 900, 3600, 2) * exp_env(0.12, 0.03, 0.004)), 0.008, 0.6)
    return bp(x, 350, 4200, 1)


@sound('radio_close', 2, 40, thr=-44, lo=200)
def _(r, k):
    x = buf(0.24)
    add(x, norm(bp(noise(r, 0.2), 700, 3200, 2) * pts(0.2, (0, 0), (0.01, 1), (0.13, 0.5), (0.14, 0), (0.2, 0))), 0, 0.6)
    add(x, clack(r, 1300, 0.025, 0.12), 0.14, 0.6)
    return bp(x, 350, 4200, 1)


# ================================================================== STINGERS (D-centred, no melody: the score owns that)
def big_hit(r, T, f0=36.7, bright=1.0):
    """Cinematic steel-and-sub hit, stereo."""
    y = buf(T, 2)
    m = buf(T)
    add(m, crack(r, 1.6, 0.004, 0.5, 0.05), 0, 0.5)
    add(m, thump(min(T, 2.2), 120, f0, 0.05, 0.5, 0.004, 2.4), 0, 1.2)
    add(m, blast_noise(r, 0.9, 5000 * bright, 200, 0.05, 0.12, -4), 0, 0.6)
    m = sat(m, 1.8, 0.08)
    add(y, m)
    for p in (-0.6, 0.6):
        s = strike(r, T, 'beam', f0 * 2 * r.cents(6), 18, T * 0.75, 1.4, 0.25, 0, 1100, -2.0)
        add(y, pan(s, p), 0, 0.4)
        s = strike(r, T, 'plate', f0 * 4 * r.cents(8), 60, T * 0.5, 0.8, 0.5, 0, 1800, -2.2)
        add(y, pan(s, -p * 0.6), 0.004, 0.24)
    w = norm(conv(m, ir_canyon(r, min(T, 4.2), 2, 1.3), T))
    return fade(y + w * 0.4, 0.0001, 0.3)


def swell(r, T, f=(180, 5200)):
    """Reverse-feeling riser ending exactly at T, stereo."""
    out = []
    for c in range(2):
        x = svf(noise(r, T, -2), pts(T, (0, f[0]), (T, f[1]), curve='exp'), 1.0, 'bp') * (tt(T) / T) ** 3.2
        m = strike(r, T, 'plate', 73.4 * 2, 50, T * 1.2, 0.8, 0.4, 0, 1500, -2)[::-1]
        out.append(norm(x) + 0.6 * norm(m))
    return np.stack(out, 1)


def act_hit(r, f0):
    T = 5.2
    x = buf(T, 2)
    add(x, norm(swell(r, 0.6)), 0, 0.5)
    add(x, norm(big_hit(r, T - 0.6, f0)), 0.6, 1)
    add(x, norm(big_hit(r, 2.0, f0, 0.6)), 1.25, 0.22)
    return x


@sound('act_title', 1, 48, 2, thr=-54, lo=18)
def _(r, k):
    # act card: swell, a hit on 0.6 s (audio.js STAGE_PRE), steel rings over the port. On D: act 1 opens in D minor
    return act_hit(r, 36.7)


@sound('act_title_g', 1, 48, 2, thr=-54, lo=18)
def _(r, k):
    # the same hit on G: act 2 opens in G minor
    return act_hit(r, 49.0)


@sound('boss_stinger', 1, 52, 2, thr=-54, lo=18)
def _(r, k):
    # rival inbound: long rip in the sky, hit on 0.85 s, minor-second steel beating
    T = 4.6
    x = buf(T, 2)
    add(x, norm(swell(r, 0.85, (300, 7000))), 0, 0.6)
    add(x, norm(big_hit(r, T - 0.85, 36.7, 1.5)), 0.85, 1)
    for f, p in ((146.8, -0.5), (155.6, 0.5)):
        s = bell(T - 0.85, f, ((1, 1, 1), (2, .5, .8), (3, .4, .6), (4.02, .25, .5), (5.03, .2, .4)), 0.9, r)
        s = sat(norm(s), 2.5) * exp_env(T - 0.85, 5, 0.03)
        add(x, pan(s, p), 0.85, 0.13)
    return x


@sound('mission_complete', 1, 48, 2, thr=-54, lo=20)
def _(r, k):
    # 1.1 s into the victory cue, so NO pitch of its own (it used to ring D-A over the cue's Gm - Eb - C):
    # the last heavy hit, dust falling off steel, latches releasing, pressure let out
    T = 4.4
    x = buf(T, 2)
    m = buf(1.8)
    add(m, crack(r, 1.6, 0.004, 0.5, 0.05), 0, 0.5)
    add(m, blast_noise(r, 1.6, 3800, 180, 0.05, 0.12, -4), 0, 0.8)
    m = sat(m, 1.6, 0.05)
    add(x, m, 0, 0.8)
    add(x, norm(conv(m, ir_canyon(r, 4.2, 2, 1.3), T)), 0, 0.4)
    for i, (t0, f, p) in enumerate(((0.75, 900, -0.4), (0.98, 1250, 0.35), (1.32, 760, 0.1))):
        add(x, pan(clack(r, f, 0.08, 0.3), p), t0, 0.2)
    h = bp(noise(r, 2.4, -1), 700, 5200) * pts(2.4, (0, 0), (0.12, 1), (0.7, 0.35), (2.4, 0))
    add(x, pan(norm(h), 0.15), 1.4, 0.10)
    return x


@sound('mission_failed', 1, 48, 2, thr=-54, lo=18)
def _(r, k):
    # reactor dies under the defeat cue (D minor): hit on D, then an UNPITCHED wind-down (the old gliding
    # semitone D3-Eb3 fought the cue's melody): turbine noise closing, flutter slowing, steel settling
    T = 4.6
    x = buf(T, 2)
    add(x, norm(big_hit(r, T, 36.7, 0.6)), 0, 0.85)
    ph = np.cumsum(pts(T, (0, 26), (T, 3), curve='exp')) / SR
    for p in (-0.45, 0.45):
        n = svf(noise(r, T, -2), pts(T, (0, 1500), (T, 110), curve='exp'), 0.9, 'bp')
        n = norm(n) * (0.62 + 0.38 * np.cos(TAU * ph + p)) * pts(T, (0, 0), (0.1, 1), (3.2, 0.5), (T, 0))
        add(x, pan(n, p), 0.03, 0.2)
    add(x, pan(groan(r, 2.6, 45, 70, 18), 0.2), 1.1, 0.24)
    return x


@sound('checkpoint', 1, 48, 2, thr=-52, lo=30)
def _(r, k):
    # quiet, reassuring (D-G-D, neutral in every act): data written, latch home
    T = 1.9
    x = buf(T, 2)
    add(x, clack(r, 760, 0.1, 0.3), 0, 0.5)
    add(x, thump(0.4, 120, 73.4, 0.02, 0.12), 0, 0.6)
    for i, (f, p) in enumerate(((587.3, -0.4), (784, 0.0), (1174.7, 0.4))):
        s = bell(1.6, f, ((1, 1, 1), (2, .25, .6), (2.76, .1, .3)), 0.33, r)
        add(x, pan(s * exp_env(1.6, 9, 0.006), p), 0.09 * i, 0.26)
    for i in range(7):
        add(x, pan(pip(r.pick([2349, 2637, 3520]), 0.03, 0.007), r.u(-0.7, 0.7)), 0.3 + 0.045 * i, 0.07)
    w = norm(conv(x[:, 0], ir_canyon(r, 1.6, 2), T))
    return x + w * 0.14


# ================================================================== WORLD
def thunder(r, T, near):
    """A lightning channel is kilometres of N-waves arriving over seconds: sum them, longest path = darkest."""
    y = buf(T, 2)
    for c in range(2):
        e = np.zeros(N(T))
        n = 420 if near else 260
        for i in range(n):
            u = r.u() ** (2.3 if near else 1.25)
            t0 = (0.004 if near else 0.1) + u * T * 0.62
            a = r.g.pareto(1.6) + 0.25
            i0 = N(t0)
            ms = r.u(1.2, 5) * (1 + 3 * u)
            w = nwave(ms, 0.9, ms / 1000 * 5, 0.0002)
            m = min(len(w), len(e) - i0)
            e[i0:i0 + m] += w[:m] * min(a, 6) * (1 - 0.72 * u) * (1 if r.u() < 0.8 else -0.6)
        roll = hp(turb(r, T, -5, 1.0, 5, 0.6), 28)
        env = pts(T, (0, 0), (0.05 if near else 0.7, 1), (T * 0.3, 0.75), (T * 0.6, 0.35), (T, 0)) * np.exp(0.5 * smooth(r, T, 2.2))
        cut = pts(T, (0, 6500 if near else 420), (0.35, 1500 if near else 380), (T * 0.5, 320), (T, 110), curve='exp')
        y[:, c] = svf(norm(e) * 1.0 + norm(roll * env) * 0.75, cut, 0.6)
    if near:
        for c in range(2):
            rip = crackle(r, 0.5, 1400 * np.exp(-tt(0.5) / 0.12), 0.0006, (900, 11000), 1.7)
            y[:, c] = norm(y[:, c])
            add(y[:, c], norm(rip), 0, 0.45)
            add(y[:, c], crack(r, 2.2, 0.006, 0.8, 0.07), 0.03, 0.9)
        add(y, thump(1.4, 90, 34, 0.08, 0.4, 0.006, 2.2), 0.03, 0.7)
        y = sat(norm(y) * 1.2, 1.7, 0.05)
    w = np.stack([conv(y[:, 0], ir_canyon(r, 3.0, 2, 1.8)[:, 0]), conv(y[:, 1], ir_canyon(r, 3.0, 2, 1.8)[:, 1])], 1)
    y = norm(y) + norm(w) * 0.4
    return squash(y, -16, 2.2, 0.02, 0.4, 3)


@sound('thunder_near', 2, 44, 2, thr=-48, lo=20)
def _(r, k):
    return thunder(r, 4.6, True)


@sound('thunder_far', 2, 20, 2, thr=-46, lo=22)
def _(r, k):
    return lp(thunder(r, 5.4, False), 700, 1)


@sound('slag_warn', 2, 40, thr=-50, lo=20)
def _(r, k):
    # 1.3 s telegraph: pressure builds under the slab, melt gurgles, pitch climbs to the eruption
    T = 1.5
    x = buf(T)
    up = pts(T, (0, 0.12), (1.25, 1), (T, 0))
    rum = svf(turb(r, T, -5, 0.8, 14, 0.8), pts(T, (0, 90), (T, 420), curve='exp'), 0.9)
    add(x, norm(hp(rum, 28) * up), 0, 1)

    def bub(q, u):
        d = q.u(0.03, 0.09)
        f = q.u(110, 260) * (1 + u)
        ph = TAU * np.cumsum(pts(d, (0, f), (d, f * q.u(1.7, 2.6)), curve='exp')) / SR
        return np.sin(ph) * exp_env(d, d * 0.3, 0.003)
    b = buf(T)
    for i in range(34):
        u = r.u() ** 0.6
        add(b, bub(r, u), u * (T - 0.12), r.u(0.2, 1) * (0.2 + u))
    add(x, norm(b), 0, 0.5)
    hiss = svf(noise(r, T), pts(T, (0, 1500), (T, 6500), curve='exp'), 1.4, 'bp') * up ** 2.2 * np.exp(0.3 * smooth(r, T, 30))
    add(x, norm(hiss), 0, 0.5)
    ph = TAU * np.cumsum(pts(T, (0, 150), (1.3, 420), (T, 430), curve='exp')) / SR
    add(x, norm(lp(np.tanh(3 * np.sin(ph) * (1 + 0.4 * np.sin(TAU * 13 * tt(T)))), 1800) * up ** 1.5), 0, 0.26)
    add(x, groan(r, 1.3, 55, 80, 30), 0.05, 0.3)
    add(x, embers(r, T, 60, 9) * up, 0, 0.18)
    return tail_mix(r, sat(x, 1.5), T, 0.12, 0.12)


@sound('slag_erupt', 3, 38, thr=-50, lo=19)
def _(r, k):
    # molten column: steam blast + wet heavy splash + spatter raining on concrete
    T = 2.7
    t = tt(T)
    x = buf(T)
    add(x, crack(r, 1.6, 0.004, 0.6, 0.05), 0, 0.7)
    add(x, thump(1.3, 110, r.u(35, 40), 0.06, 0.32, 0.004, 2.6), 0, 1.15)
    j = turb(r, T, -3, 0.7, 45, 1.3)
    j = svf(j, pts(T, (0, 1200), (0.08, 6200), (0.7, 2400), (T, 400), curve='exp'), 0.7) * pts(T, (0, 0), (0.03, 1), (0.5, 0.7), (1.3, 0.2), (T, 0))
    add(x, norm(hp(j, 50)), 0, 1.05)
    lo_ = svf(turb(r, T, -5, 0.9, 12, 1), 260, 0.9) * pts(T, (0, 0), (0.1, 1), (0.9, 0.4), (T, 0))
    add(x, norm(hp(lo_, 30)), 0, 0.7)
    x = sat(x, 1.9, 0.1)

    def spat(q, u):
        d = q.u(0.05, 0.16)
        s = svf(noise(q, d), pts(d, (0, q.u(1200, 3400)), (d, q.u(300, 700)), curve='exp'), 1.6, 'bp') * exp_env(d, d * 0.22, 0.002)
        s = norm(s)
        add(s, thump(d, 170, 80, 0.012, 0.022), 0, 0.5)
        return s
    add(x, norm(grains(r, T, 46, 0.25, 2.2, spat, 0.9)), 0, 0.32)
    siz = hp(noise(r, T, 1), 3500) * pts(T, (0, 0), (0.4, 0.5), (0.9, 1), (T, 0)) * np.exp(0.35 * smooth(r, T, 24))
    add(x, norm(siz), 0, 0.17)
    add(x, embers(r, T, 700, 0.9), 0.05, 0.2)
    return squash(tail_mix(r, x, T, 0.16, 0.26), -14, 2.4, 0.006, 0.2, 3)


@sound('power_down', 2, 32, 2, thr=-52, lo=20)
def _(r, k):
    # a sector of the port goes dark: contactors slam one after another, transformers sag
    T = 3.4
    y = buf(T, 2)
    f = pts(T, (0, 100), (0.25, 97), (2.2, 34), (T, 26), curve='exp')
    ph = TAU * np.cumsum(f) / SR
    hum = sum(a * np.sin(ph * m + 0.3 * m) for m, a in ((1, .5), (2, 1), (3, .35), (4, .6), (6, .4), (8, .25), (12, .15)))
    hum = np.tanh(1.6 * hum) * pts(T, (0, 0), (0.02, 1), (0.8, 0.7), (T, 0))
    add(y, norm(lp(hum, 1800)), 0, 0.34)
    wf = pts(T, (0, 2400), (2.4, 170), (T, 120), curve='exp')
    add(y, norm(svf(noise(r, T), wf, 14, 'bp') * pts(T, (0, 0), (0.03, 1), (1.6, 0.3), (T, 0))), 0, 0.12)
    for i, t0 in enumerate((0.0, 0.34, 0.62, 0.86, 1.06)):
        s = strike(r, 0.9, 'plate', r.u(105, 170), 60, 0.55, 0.7, 0.7, 2, 1700, -2.2)
        add(s, thump(0.4, 130, 48, 0.03, 0.1), 0, 0.9)
        add(s, norm(arc(r, 0.2, 180, 0.6) * exp_env(0.2, 0.04)), 0.002, 0.32)
        p = [-0.7, -0.35, 0.05, 0.4, 0.75][i] * (1 if k == 0 else -1)
        s = lp(s, 9000 - 1500 * i, 1)
        add(y, pan(s, p), t0, 1.0 * 0.8 ** i)
    add(y, norm(conv(y.mean(1), ir_canyon(r, 3.0, 2, 1.5))), 0, 0.34)
    return y


@sound('steel_collapse', 2, 34, thr=-50, lo=18)
def _(r, k):
    # gantry gives way: groan, two failures, tonnes of girder arrive, settle
    T = 4.4
    x = buf(T)
    add(x, groan(r, 1.7, 48, 70, 20), 0, 0.55)
    for t0, g in ((0.55, 0.45), (1.0, 0.6)):
        add(x, crack(r, 1.0, 0.003, 0.5), t0, g * 0.6)
        add(x, strike(r, 1.4, 'beam', r.u(130, 180), 14, 1.1, 0.4, 0.5, 2, 2600, -1.4), t0, g)
    H = 1.55
    y = buf(T - H)
    add(y, thump(1.5, 95, 31, 0.06, 0.4, 0.004, 2.6), 0, 1.2)
    add(y, blast_noise(r, 1.0, 3500, 180, 0.06, 0.16, -4, 0.7, 30, 0.6, 35), 0, 0.8)
    y = sat(y, 1.8)
    for i in range(7):
        add(y, strike(r, 2.0, r.pick(['beam', 'plate']), r.u(62, 210), 50, r.u(0.8, 1.7), r.u(0.5, 1.3), 0.7, 3, 1600, -2), r.u(0, 0.5) if i else 0, r.u(0.3, 0.7))
    add(y, norm(grains(r, T - H, 34, 0.1, 2.2, lambda q, u: scrap(q, u, (120, 1200), (0.2, 0.9)), 1.2)), 0, 0.4)
    add(y, norm(grains(r, T - H, 60, 0.05, 2.4, chip, 1.3)), 0, 0.14)
    dust = bp(turb(r, T - H, -3, 0.7, 9), 200, 2500, 1) * pts(T - H, (0, 0), (0.25, 1), (1.4, 0.4), (T - H, 0))
    add(y, norm(dust), 0, 0.22)
    add(x, y, H, 0.95)
    return squash(tail_mix(r, x, T, 0.16, 0.3), -14, 2.2, 0.006, 0.25, 3)


@sound('distant_clang', 3, 24, thr=-46)
def _(r, k):
    T = 3.2
    x = strike(r, T, ['beam', 'plate', 'beam'][k], [96, 71, 138][k] * r.cents(60), 40, 2.0, 1.6, 0.3, k, 700, -2.5)
    add(x, thump(0.5, 95, 50, 0.03, 0.12), 0, 0.4)
    w = norm(conv(x, ir_canyon(r, 3.0, 1, 1.6)))
    return lp(x * 0.6 + w * 0.8, 1500, 1)


# ================================================================== HV-9 BULWARK
@sound('heavy_stomp', 4, 32, thr=-50, lo=17)
def _(r, k):
    # hundreds of tonnes per leg: 30 Hz ground wave, slab fracture, leg-column ring, dampers
    T = 2.0
    x = buf(T)
    add(x, lp(nwave(5, 0.9), 2500, 1), 0, 0.55)
    add(x, thump(1.4, 82, r.u(28, 31.5), 0.06, 0.33, 0.004, 2.8), 0, 1.3)
    add(x, blast_noise(r, 0.7, 2400, 150, 0.045, 0.09, -4.5, 0.6, 40, 0.4, 35), 0, 0.9)
    x = sat(x, 2.0, 0.06)
    add(x, strike(r, 1.7, 'plate', r.u(52, 66), 90, 1.1, 1.6, 0.5, 2, 900, -2.2), 0.004, 0.45)
    add(x, norm(grains(r, 1.2, 16, 0.02, 0.8, lump, 1.6)), 0, 0.32)
    add(x, norm(grains(r, 1.2, 60, 0.0, 0.8, chip, 1.7)), 0, 0.2)
    add(x, hydraulic(r, 0.9, 1500, 0.25), 0.22, 0.12)
    add(x, servo(r, 0.8, 95, 160), 0.3, 0.045)
    return squash(tail_mix(r, x, T, 0.2, 0.24), -14, 2.3, 0.006, 0.18, 3)


@sound('mortar_launch', 3, 40, thr=-50, lo=18)
def _(r, k):
    # 400 mm tube: hollow 'TOONK' (tube resonance) more than a crack
    T = 2.1
    x = buf(T)
    add(x, crack(r, 1.9, 0.004, 0.5, 0.05), 0, 0.7)
    add(x, thump(1.0, 105, 40, 0.05, 0.24, 0.003, 2.6), 0, 1.1)
    e = np.concatenate([nwave(2.4, 0.9), np.zeros(N(0.05))]) + 0.0
    tube = modal(r, 0.9, np.array([1, 3, 5, 7, 9, 11]) * r.u(66, 72), e, 0.42, 500, -2.5, 0.31, 0.003)
    add(x, norm(tube), 0, 0.85)
    add(x, blast_noise(r, 0.9, 5200, 250, 0.045, 0.11, -3.5, 0.6, 50, 0.8, 50), 0, 0.85)
    x = sat(x, 1.9, 0.1)
    add(x, strike(r, 0.9, 'plate', 130, 50, 0.45, 0.8, 0.6, 2, 1700), 0.16, 0.24)
    return squash(tail_mix(r, x, T, 0.2, 0.36), -14, 2.4, 0.005, 0.2, 3)


@sound('mortar_whistle', 2, 36, thr=-46, lo=80)
def _(r, k):
    # incoming: pitch falls while the shell accelerates down, then the air tears just before impact
    T = 1.7
    t = tt(T)
    f = pts(T, (0, 1750), (0.7, 1320), (1.3, 830), (T, 480), curve='exp') * r.cents(120)
    ph = TAU * np.cumsum(f * (1 + 0.012 * np.sin(TAU * 17 * t) + 0.006 * smooth(r, T, 40))) / SR
    env = pts(T, (0, 0), (0.5, 0.3), (1.35, 1), (1.6, 0.9), (T, 0)) ** 1.4
    s = np.sin(ph) + 0.35 * np.sin(2.01 * ph) + 0.12 * np.sin(3.02 * ph)
    s = s * (0.7 + 0.3 * smooth(r, T, 26))
    a = svf(noise(r, T), f, 7, 'bp')
    rush = svf(turb(r, T, -2, 0.5, 60), pts(T, (0, 1500), (T, 420), curve='exp'), 0.9, 'bp') * pts(T, (0, 0), (0.9, 0.2), (1.6, 1), (T, 0))
    x = norm(s * env) * 0.5 + norm(a * env) * 0.8 + norm(rush) * 0.6
    return tail_mix(r, x, T, 0.1, 0.2)


@sound('shield_break', 2, 44, thr=-52, lo=19)
def _(r, k):
    # energised armour screen fails: shock, crystalline fracture of ceramic tiles, field discharge
    T = 2.8
    x = buf(T)
    add(x, crack(r, 1.1, 0.003, 0.7, 0.05), 0, 1)
    add(x, thump(1.2, 140, 40, 0.06, 0.28, 0.003, 2.6), 0, 1.1)
    add(x, blast_noise(r, 0.8, 11000, 700, 0.05, 0.1, -1.5, 0.6, 90, 1), 0, 0.8)
    x = sat(x, 1.9, 0.1)

    def shard(q, u):
        return strike(q, 0.35, 'plate', q.u(900, 2600), 16, q.u(0.05, 0.28), 0.07, 0.4, 1, 6500, -1)
    add(x, norm(grains(r, T, 70, 0.0, 1.8, shard, 2.0)), 0.004, 0.5)
    a = arc(r, 1.6, pts(1.6, (0, 330), (1.6, 45)), 0.5) * exp_env(1.6, 0.38)
    add(x, norm(a), 0.004, 0.55)
    f = pts(1.5, (0, 900), (1.5, 60), curve='exp')
    ph = TAU * np.cumsum(f) / SR
    add(x, norm(np.sin(ph + 1.8 * np.sin(ph * 1.51)) * exp_env(1.5, 0.35)), 0.01, 0.3)
    add(x, strike(r, 2.2, 'plate', 76, 80, 1.5, 0.9, 0.8, 3, 1500, -2), 0.002, 0.42)
    return squash(tail_mix(r, x, T, 0.18, 0.32), -14, 2.4, 0.005, 0.2, 3)


@sound('heavy_ram', 2, 40, thr=-50, lo=18)
def _(r, k):
    # two hulls meet: slam, plates fold, long grinding shriek
    T = 2.2
    x = buf(T)
    add(x, crack(r, 1.4, 0.003, 0.7, 0.05), 0, 0.8)
    add(x, thump(1.0, 110, 34, 0.05, 0.27, 0.002, 2.8), 0, 1.25)
    for f in (74, 121, 205):
        add(x, strike(r, 1.6, 'plate', f * r.cents(60), 80, 0.9, 0.8, 0.9, 4, 1800, -1.9), r.u(0, 0.02), 0.55)
    x = sat(x, 1.8, 0.1)
    add(x, res_steel(r, 1.4, 170, 0.42, 1, 60, 0.6), 0.05, 0.5)
    add(x, groan(r, 1.2, 66, 100, 44), 0.2, 0.3)
    add(x, embers(r, 1.6, 900, 0.4), 0.04, 0.2)
    add(x, norm(grains(r, 1.8, 14, 0.2, 1.4, scrap)), 0, 0.24)
    return squash(tail_mix(r, x, T, 0.2, 0.26), -14, 2.4, 0.005, 0.18, 3)


@sound('heavy_rotary', 5, 40, thr=-44, lo=24)
def _(r, k):
    # one round of the rotary cannon (fires ~14-20 / s: short body, no long tail, solid low punch)
    T = 0.42
    x = buf(T)
    add(x, crack(r, r.u(0.4, 0.5), 0.0019, 0.6), 0, 0.9)
    add(x, blast_noise(r, 0.2, 7000, 550, 0.011, 0.024, -2.5, 0.4, 130, 0.9, 110), 0.0002, 1)
    add(x, thump(0.2, 210, r.u(66, 74), 0.013, 0.045, 0.0006, 2.4), 0.0003, 1.0)
    x = sat(x, 2.2, 0.15)
    add(x, clack(r, r.u(1000, 1300), 0.035, 0.15), 0.018, 0.2)
    return tail_mix(r, x, T, 0.2, 0.1)


@sound('rotary_tail', 1, 32, thr=-50)
def _(r, k):
    # burst ends: last echo + barrels winding down
    T = 2.2
    s = far_shot(r, T, False)
    f = pts(T, (0, 520), (1.8, 60), (T, 50), curve='exp')
    ph = TAU * np.cumsum(f) / SR
    sp = (np.sin(ph) + 0.6 * np.sin(2 * ph) + 0.5 * np.sin(6.02 * ph)) * (1 + 0.4 * np.sin(ph / 6)) * pts(T, (0, 0), (0.05, 1), (1.2, 0.3), (T, 0))
    return norm(s) + norm(lp(sp, 3500)) * 0.22


@sound('heavy_intro', 1, 48, 2, thr=-54, lo=17)
def _(r, k):
    # BULWARK wakes: foghorn-like pressure horns (C - Db - G, act 3 drops on them at 0.5 s) over three leg servos, floor shaking
    T = 4.8
    y = buf(T, 2)
    for f, p, t0 in ((65.4, -0.4, 0.0), (69.3, 0.4, 0.02), (98.0, 0, 0.05)):
        d = 3.0
        t = tt(d)
        ph = TAU * np.cumsum(f * pts(d, (0, 0.86), (0.25, 1), (2.4, 1), (d, 0.9)) * (1 + 0.003 * smooth(r, d, 20))) / SR
        s = sum(np.sin(ph * m + 0.4 * m) / m ** 0.75 for m in range(1, 16))
        s = svf(np.tanh(1.6 * s), pts(d, (0, 180), (0.3, 1100), (2.2, 800), (d, 160), curve='exp'), 1.1)
        s = (norm(s) + 0.25 * norm(bp(turb(r, d, -2, 0.5, 40), 300, 2500, 1))) * pts(d, (0, 0), (0.18, 1), (2.3, 0.85), (d, 0))
        add(y, pan(s, p), 0.5 + t0, 0.42)
    st = fade(norm(SOUNDS['heavy_stomp']['fn'](r, 0)), 0.0001, 0.3)
    add(y, pan(st, -0.35), 0, 0.8)
    add(y, pan(st, 0.35), 2.6, 0.7)
    add(y, pan(groan(r, 2.0, 46, 74, 22), 0.2), 0.3, 0.24)
    w = norm(conv(y.mean(1), ir_canyon(r, 4.2, 2, 1.5)))
    return y + w * 0.5


@sound('heavy_death', 1, 42, 2, thr=-54, lo=17)
def _(r, k):
    # death chain, 7 s: hull failures walk across the body, a held groan, then the magazine
    T = 8.4
    y = buf(T, 2)
    for t0, p, g in ((0, -0.4, 0.62), (0.42, 0.5, 0.45), (0.78, 0.0, 0.5), (1.3, -0.6, 0.4), (1.62, 0.4, 0.55), (2.25, 0.1, 0.42)):
        add(y, pan(norm(explosion(r, 1.9, r.u(0.1, 0.45))), p), t0, g)
    add(y, pan(groan(r, 2.9, 38, 56, 15), 0), 0.9, 0.42)
    add(y, norm(swell(r, 0.7, (120, 2500))), 2.65, 0.34)
    big = norm(explosion(r, 4.6, 1.0, 1.2))
    H = 3.35
    add(y, big, H, 1.15)
    add(y, thump(2.2, 80, 27, 0.1, 0.6, 0.006, 2.6), H, 0.6)
    for i in range(6):
        p = r.u(-0.8, 0.8)
        add(y, pan(strike(r, 2.0, 'beam', r.u(60, 150), 14, 1.5, 1.2, 0.5, 3, 1400, -2), p), H + 0.7 + r.u(0, 1.6), r.u(0.12, 0.3))
    w = norm(conv(y.mean(1), ir_canyon(r, 4.4, 2, 1.4)))
    return fade(squash(y + w * 0.5, -14, 2.4, 0.008, 0.3, 3), 0.0001, 1.8)


@sound('boss_death', 1, 52, 2, thr=-54, lo=17)
def _(r, k):
    # rival rig: generator overload whine, cut to nothing, then the detonation
    T = 5.6
    y = buf(T, 2)
    H = 0.95
    f = pts(H, (0, 240), (H, 2600), curve='exp')
    ph = TAU * np.cumsum(f) / SR
    wh = (np.sin(ph) + 0.5 * np.sin(1.5 * ph)) * pts(H, (0, 0), (H - 0.06, 1), (H - 0.03, 0), (H, 0))
    add(y, norm(wh * (1 + 0.4 * smooth(r, H, 80))), 0, 0.22)
    add(y, norm(arc(r, H, pts(H, (0, 70), (H, 420)), 0.5) * pts(H, (0, 0.3), (H - 0.06, 1), (H - 0.03, 0), (H, 0))), 0, 0.42)
    add(y, norm(explosion(r, T - H, 0.95)), H, 1.1)
    add(y, pan(res_steel(r, 2.0, 88, 0.7, 1, 50, 1.4), 0.3), H + 0.25, 0.28)
    w = norm(conv(y.mean(1), ir_canyon(r, 4.2, 2, 1.3)))
    return squash(y + w * 0.45, -14, 2.4, 0.008, 0.3, 3)


# ================================================================== LOOPS (rendered loop + crossfade, exact length)
def wind(r, T, lo, hi, gust, rate, q=1.1):
    g = smooth(r, T, rate)
    c = np.exp(np.log(lo) + (np.log(hi) - np.log(lo)) * (0.5 + 0.28 * g).clip(0, 1))
    x = svf(turb(r, T, -2, 0.25, 12), c, q, 'bp')
    return x / np.std(x) * np.exp(gust * g - gust * gust * 0.5)


def st(fn):
    return np.stack([fn(0), fn(1)], 1)


@sound('amb_dusk', 1, 29, 2, loop=(12, 2.0), lo=25)
def _(r, k):
    # SLACK TIDE: slow swell on the quay wall, warm light wind, rigging ticks, a far foundry breath
    T = 14
    g = smooth(r, T, 0.18)
    sw = 0.5 + 0.5 * np.sin(TAU * tt(T) / 6.0)
    def side(c):
        sea = svf(turb(r, T, -3.5, 0.3, 6), 260 + 900 * sw ** 2, 0.7) * (0.35 + 0.65 * sw ** 1.5)
        lap = bp(turb(r, T, -1, 0.9, 5), 500, 2600, 1) * np.clip(np.roll(sw, N(0.7 + 0.2 * c)), 0, 1) ** 6
        w = wind(r, T, 260, 620, 0.35, 0.35, 0.8)
        return norm(sea) * 0.8 + norm(lap) * 0.22 + norm(w) * 0.32
    y = st(side)
    d = svf(turb(r, T, -5, 0.2, 3), 95, 2.0)
    y += (norm(d) * 0.3)[:, None]
    ticks = grains(r, T, 9, 0.5, 13.5, lambda q, u: strike(q, 0.5, 'beam', q.u(900, 1700), 7, 0.4, 0.15, 0.1, 1, 4000, -2), 1, (0.3, 1), 0, 2)
    return y + norm(ticks) * 0.05


@sound('amb_storm', 1, 36, 2, loop=(12, 2.0), lo=25)
def _(r, k):
    # BLACKOUT: gale in layers - body buffeting, gantry howl (vortex tones), ash grit on armour
    T = 14
    def side(c):
        body = wind(r, T, 110, 420, 0.75, 0.55, 0.7)
        mid = wind(r, T, 420, 1300, 0.7, 0.8, 1.6)
        howl = 0
        g = smooth(r, T, 0.6)
        for f in (310, 463, 742):
            h = svf(noise(r, T), f * (1 + 0.09 * g), 22, 'bp')
            howl = howl + h / np.std(h) * np.exp(1.1 * g + 0.3 * smooth(r, T, 1.2) - 1) * (300 / f)
        grit = crackle(r, T, 260 * np.exp(1.0 * smooth(r, T, 0.9)), 0.0005, (2600, 11000), 2.6)
        hiss = hp(noise(r, T, -1), 3000) * np.exp(0.7 * smooth(r, T, 0.8))
        return norm(body) * 0.95 + norm(mid) * 0.42 + norm(howl) * 0.3 + norm(grit) * 0.1 + norm(hiss) * 0.14
    y = st(side)
    rat = grains(r, T, 22, 0.2, 13.5, lambda q, u: strike(q, 0.3, 'plate', q.u(210, 420), 26, 0.18, 0.6, 0.6, 3, 1800), 1, (0.2, 1), 0, 2)
    return y + norm(rat) * 0.12


@sound('amb_night', 1, 27, 2, loop=(12, 2.0), lo=24)
def _(r, k):
    # BULWARK: grid dead. Emergency transformer beating at 50 / 51.3 Hz, dripping steel, thin wind
    T = 14
    t = tt(T)
    def side(c):
        h = sum(a * np.sin(TAU * f * t + r.u(0, 6)) for f, a in ((50, .7), (51.25, .5), (100, .55), (102.5, .3), (150, .22), (300, .12), (302, .1)))
        h = np.tanh(h) * (0.8 + 0.2 * smooth(r, T, 0.5))
        w = wind(r, T, 170, 420, 0.4, 0.3, 1.0)
        air = svf(noise(r, T, -4), 160, 0.8)
        return norm(h) * 0.42 + norm(w) * 0.3 + norm(air) * 0.5
    y = st(side)
    drip = grains(r, T, 13, 0.3, 13.6, lambda q, u: pip(q.u(1100, 2300), 0.06, 0.012, q.u(700, 1000), 0.1), 1, (0.2, 1), 0, 2)
    cl = grains(r, T, 4, 1.0, 12, lambda q, u: lp(strike(q, 1.6, 'beam', q.u(90, 170), 14, 1.2, 1.4, 0.2, 1, 700), 1200), 1, (0.5, 1), 0, 2)
    w = norm(conv((drip * 0.7 + cl).mean(1), ir_canyon(r, 3.0, 2)))
    return y + norm(drip) * 0.05 + norm(cl) * 0.11 + w * 0.07


@sound('amb_furnace', 1, 34, 2, loop=(12, 2.0), lo=22)
def _(r, k):
    # CINDERHOUND: blast furnace on tap - combustion roar with a 34 Hz flutter, melt, embers
    T = 14
    fl = smooth(r, T, 7)
    def side(c):
        roar = svf(turb(r, T, -4, 0.55, 11, 0.8), 420 * np.exp(0.25 * fl), 0.8) * np.exp(0.18 * smooth(r, T, 30))
        blast = svf(turb(r, T, -1.5, 0.5, 20, 0.6), 1500 * np.exp(0.2 * fl), 1.0, 'bp')
        sub = svf(noise(r, T, -3), 44, 4, 'bp') * np.exp(0.4 * smooth(r, T, 1.5))
        em = crackle(r, T, 26, 0.0011, (1100, 7000), 1.9)
        return norm(roar) * 0.95 + norm(blast) * 0.24 + norm(sub) * 0.42 + norm(em) * 0.16
    y = st(side)

    def bub(q, u):
        d = q.u(0.05, 0.14)
        f = q.u(90, 210)
        return np.sin(TAU * np.cumsum(pts(d, (0, f), (d, f * 2), curve='exp')) / SR) * exp_env(d, d * 0.3, 0.004)
    return y + norm(grains(r, T, 60, 0.1, 13.7, bub, 1, (0.2, 1), 0, 2)) * 0.13


@sound('siren', 1, 28, 1, loop=(6, 0.0), lo=80)
def _(r, k):
    # port emergency siren across the water: two-stator mechanical siren, 6 s wind-up / down cycle
    T = 6.0
    t = tt(T)
    f = 395 + 125 * (0.5 - 0.5 * np.cos(TAU * t / T))
    f = f * round(np.sum(f) / SR) / (np.sum(f) / SR)     # whole cycles: phase-exact loop
    ph = TAU * np.cumsum(f) / SR
    s = sum(np.sin(m * ph) * a for m, a in ((1, 1), (2, .55), (3, .5), (4, .2), (5, .22), (6, .1), (7, .1)))
    # circular canyon response: convolve three periods, keep the middle one
    s3 = np.tile(np.tanh(s * 0.9), 3)
    w = conv(s3, ir_canyon(r, 3.0, 1, 1.7))[N(T):N(2 * T)]
    return lp(np.tile(norm(np.tanh(s * 0.9)) * 0.35 + norm(w), 3), 2300, 1)[N(T):N(2 * T)]


@sound('boost_loop', 1, 48, 1, loop=(3.5, 0.8), lo=30)
def _(r, k):
    # main booster: overlapping jet columns, crackle, nozzle resonances
    T = 4.3
    a = svf(turb(r, T, -3.5, 0.35, 34, 1.4), 1500, 0.7)
    b = svf(turb(r, T, -1, 0.3, 90, 1.0), 3200, 0.8, 'bp')
    n = sum(svf(noise(r, T), f, 7, 'bp') for f in (118, 187, 296, 455))
    return norm(a) + norm(b) * 0.3 + norm(n) * 0.34


@sound('ab_loop', 1, 48, 1, loop=(3.5, 0.8), lo=28)
def _(r, k):
    # assault boost: shock-cell screech + heavy skewed crackle over a 27 Hz combustion pulse
    T = 4.3
    t = tt(T)
    a = turb(r, T, -3, 0.5, 45, 2.4) * (1 + 0.35 * np.sin(TAU * 27 * t + 0.8 * smooth(r, T, 5)))
    a = svf(a, 3800, 0.7)
    s = svf(noise(r, T), 1240 * (1 + 0.02 * smooth(r, T, 9)), 9, 'bp') + 0.5 * svf(noise(r, T), 2510, 12, 'bp')
    lo_ = svf(turb(r, T, -5, 0.4, 20), 130, 1.2)
    return sat(norm(a) + norm(s) * 0.2 + norm(lo_) * 0.5, 1.5, 0.08)


@sound('rocket_loop', 1, 40, 1, loop=(2.0, 0.5), lo=80)
def _(r, k):
    T = 2.5
    a = svf(turb(r, T, -2.5, 0.4, 70, 1.8), 4200, 0.7)
    b = svf(turb(r, T, 0, 0.3, 150), 2100, 1.4, 'bp')
    return norm(hp(a, 130)) + norm(b) * 0.4


@sound('heavy_engine', 1, 32, 1, loop=(4.0, 0.0), lo=20)
def _(r, k):
    # BULWARK power pack: slow twin-bank diesel, 11.5 Hz firing, exactly periodic over 4 s
    T = 4.0
    t = tt(3 * T)
    e = np.zeros(len(t))
    base = r.n(46) * 0.12
    for c in range(3):
        for i in range(46):
            j = int((c * T + (i + base[i] * 0.25) * T / 46) * SR)
            w = nwave(9, 0.8, 0.05, 0.0008)
            if 0 <= j < len(e) - len(w):
                e[j:j + len(w)] += w * (1 + base[(i * 7) % 46]) * (1.25 if i % 4 == 0 else 1)
    x = svf(e, 420, 1.0) + modal(r, 3 * T, plate_modes(r, 92, 36, 1.5, 0.04, 2400), e * 0.05, 0.16, 700, -2) * 0.8
    f = 184.0
    tb = sum(a * np.sin(TAU * f * m * t) for m, a in ((1, .5), (2, .3), (3, .3), (6, .16)))
    y = norm(x) + tb * 0.09
    return y[N(T):N(2 * T)]
