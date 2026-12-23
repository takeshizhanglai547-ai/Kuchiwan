// 効果音のレシピ。ID -> {make(r)->Float32Array, vol, n(変種数), loop, ref(基準距離m), bus}
import { SR, TAU, mk, add, mix, gain, norm, drive, fade, loopify, bq, noise, brown, burst, modes, osc, pluck, reverb, formant, VOWEL, mtof } from './dsp.js';
const S = {};
const def = (id, vol, make, o = {}) => { S[id] = { vol, make, n: o.n || 1, loop: !!o.loop, ref: o.ref || 5, bus: o.bus || 'sfx', peak: o.peak || 0.9, rate: o.rate ?? 0.05, echo: o.echo || 0, seg: o.seg || null }; };
const seq = (sec, ...parts) => { const o = mk(sec); for (const [x, at = 0, g = 1] of parts) mix(o, x, at, g); return o; };
const ex = (t, d) => Math.exp(-t / d);

// ---- 足音（つっかけ＋地面）
const step = (body, bodyDec, type, f, q, dec, grit = 0) => (r) => {
  const o = mk(0.24); mix(o, burst(0.2, r, type, f * r.range(0.85, 1.15), q, dec), 0, 0.8); mix(o, modes(0.12, [[body * r.range(0.9, 1.1), bodyDec, 1]]), 0, 0.9);
  if (grit) for (let k = 0; k < grit; k++) mix(o, burst(0.03, r, 'bp', r.range(1800, 6500), 3, 0.004), r.range(0.002, 0.11), r.range(0.3, 0.9));
  mix(o, burst(0.05, r, 'bp', 2600, 1.5, 0.008), r.range(0.045, 0.06), 0.35); return fade(o); };
def('step_asphalt', 0.2, step(150, 0.018, 'bp', 1500, 0.8, 0.014), { n: 4, ref: 2.5 });
def('step_floor', 0.26, (r) => fade(seq(0.24, [modes(0.2, [[128, 0.045, 1], [262, 0.03, 0.5], [540, 0.015, 0.25]], 0.08, r)], [burst(0.05, r, 'lp', 2400, 0.7, 0.01), 0, 0.5])), { n: 4, ref: 2.5 });
def('step_dirt', 0.2, step(105, 0.03, 'lp', 900, 0.7, 0.03, 2), { n: 4, ref: 2.5 });
def('step_grass', 0.16, step(95, 0.02, 'bp', 3800, 0.6, 0.045, 5), { n: 4, ref: 2.5 });
def('step_gravel', 0.26, step(110, 0.02, 'bp', 2600, 0.7, 0.03, 16), { n: 4, ref: 2.5 });
const splish = (sec, k, lo, hi) => (r) => { const o = mk(sec); mix(o, burst(sec, r, 'bp', (t) => 700 + 1800 * ex(t, 0.08), 0.7, sec * 0.28, 0.006), 0, 0.8);
  for (let i = 0; i < k; i++) { const f = r.range(lo, hi), at = r.range(0, sec * 0.6); add(o, at, 0.05, (t) => Math.sin(TAU * (f * t + f * 6 * t * t)) * ex(t, 0.012) * 0.5 * Math.min(1, t * 900)); } return fade(o); };
def('step_water', 0.24, splish(0.32, 6, 500, 1500), { n: 4, ref: 3 });
def('step_paddy', 0.28, (r) => { const o = splish(0.36, 4, 220, 700)(r); add(o, 0.03, 0.16, (t) => Math.sin(TAU * (130 * t - 260 * t * t)) * ex(t, 0.05) * 0.9); return fade(o); }, { n: 4, ref: 3 });
def('splash', 0.75, splish(1.3, 42, 350, 1700), { n: 2, ref: 8 });
def('land', 0.4, (r) => fade(seq(0.35, [modes(0.3, [[72, 0.06, 1], [140, 0.03, 0.4]])], [burst(0.3, r, 'lp', 900, 0.7, 0.05), 0, 0.7])), { n: 2 });
def('jump', 0.22, (r) => burst(0.25, r, 'bp', (t) => 500 + 2600 * t * 4, 1.1, 0.07, 0.05), { n: 2 });
def('roll', 0.35, (r) => { const o = mk(0.7); for (let i = 0; i < 5; i++) mix(o, burst(0.2, r, 'lp', r.range(500, 1300), 0.8, 0.04), i * 0.1, r.range(0.4, 1)); return fade(o); }, { n: 2 });

// ---- 打撃
const whoosh = (sec, f0, f1, q) => (r) => { const x = bq(noise(sec, r), 'bp', (t) => { const k = Math.sin(Math.PI * Math.min(1, t / sec)); return f0 + (f1 - f0) * k * k; }, q); return gain(x, (t) => Math.sin(Math.PI * Math.min(1, t / sec)) ** 2.4); };
def('whoosh', 0.3, whoosh(0.24, 420, 2100, 1.6), { n: 3 });
def('whoosh_heavy', 0.42, whoosh(0.42, 160, 1050, 1.5), { n: 3 });
const thud = (f, d, nf, nd, slap) => (r) => { const o = mk(0.45); add(o, 0, 0.4, (t) => Math.sin(TAU * (f * t + f * 0.028 * (1 - ex(t, 0.02)))) * ex(t, d)); mix(o, burst(0.3, r, 'lp', nf * r.range(0.85, 1.2), 0.8, nd), 0, 0.8); mix(o, burst(0.06, r, 'bp', slap * r.range(0.9, 1.1), 1.2, 0.009), 0, 0.9); return fade(drive(o, 1.8), 0.0006); };
def('punch', 0.62, thud(92, 0.07, 1300, 0.03, 2200), { n: 4 });
def('kick', 0.7, thud(68, 0.1, 900, 0.045, 1500), { n: 3 });
def('body_fall', 0.6, (r) => fade(seq(0.8, [thud(58, 0.12, 700, 0.07, 900)(r)], [thud(80, 0.05, 900, 0.04, 1400)(r), 0.16, 0.45], [burst(0.4, r, 'lp', 700, 0.7, 0.1), 0.2, 0.2])), { n: 3 });
def('hit_wood', 0.6, (r) => fade(seq(0.4, [modes(0.4, [[430, 0.045, 1], [980, 0.03, 0.6], [1720, 0.018, 0.4], [210, 0.04, 0.6]], 0.08, r)], [burst(0.05, r, 'hp', 1500, 0.7, 0.006), 0, 0.6]), 0.0005), { n: 3 });
def('hit_umbrella', 0.5, (r) => fade(seq(0.4, [modes(0.3, [[620, 0.03, 0.6], [2850, 0.05, 0.35], [4100, 0.04, 0.2]], 0.06, r)], [burst(0.18, r, 'bp', 1200, 0.7, 0.035), 0, 0.9]), 0.0005), { n: 2 });
def('hit_daikon', 0.66, (r) => fade(seq(0.45, [modes(0.3, [[240, 0.028, 1], [390, 0.022, 0.5]], 0.08, r)], [burst(0.3, r, 'bp', (t) => 1700 * ex(t, 0.12) + 350, 0.9, 0.05), 0, 0.8], [burst(0.12, r, 'bp', 3200, 2, 0.012), 0.012, 0.5])), { n: 3 });
def('hit_metal', 0.55, (r) => fade(seq(1, [modes(1, [[510, 0.16, 0.8], [1190, 0.22, 0.6], [2040, 0.18, 0.5], [3330, 0.12, 0.35], [4870, 0.08, 0.25]], 0.07, r)], [burst(0.05, r, 'hp', 2500, 0.7, 0.006), 0, 0.7]), 0.0004), { n: 3 });
def('hit_kuwa', 0.62, (r) => fade(seq(0.9, [modes(0.9, [[1460, 0.2, 0.5], [2510, 0.16, 0.4], [3900, 0.09, 0.3]], 0.05, r)], [thud(84, 0.06, 800, 0.03, 1700)(r), 0, 1]), 0.0004), { n: 2 });
def('hit_concrete', 0.55, (r) => fade(seq(0.5, [burst(0.4, r, 'bp', 700, 0.8, 0.035)], [modes(0.2, [[160, 0.03, 0.8], [330, 0.02, 0.4]], 0.05, r)], [burst(0.35, r, 'hp', 2600, 0.7, 0.06), 0.03, 0.22]), 0.0005), { n: 3 });
def('clack', 0.5, (r) => fade(seq(0.3, [modes(0.1, [[2350, 0.012, 1], [3900, 0.009, 0.7]], 0.05, r)], [modes(0.1, [[2100, 0.013, 1], [3600, 0.009, 0.7]], 0.05, r), 0.075, 0.8], [modes(0.1, [[2450, 0.012, 1], [4000, 0.008, 0.6]], 0.05, r), 0.15, 0.6]), 0.0004), { n: 3 });
def('geta', 0.5, (r) => fade(modes(0.25, [[760, 0.03, 1], [1650, 0.02, 0.6], [2900, 0.01, 0.3]], 0.06, r), 0.0004), { n: 3 });
def('ball_hit', 0.5, (r) => fade(modes(0.3, [[1180, 0.03, 1], [2480, 0.016, 0.5], [360, 0.02, 0.5]], 0.03, r), 0.0004), { n: 2 });

// ---- 破壊
const shards = (sec, k, lo, hi, dec, spread) => (r) => { const o = mk(sec); for (let i = 0; i < k; i++) { const at = Math.min(sec - 0.05, -Math.log(1 - r.next() * 0.98) * spread), f = r.range(lo, hi); mix(o, modes(0.3, [[f, dec * r.range(0.5, 1.4), 1], [f * 1.51, dec * 0.6, 0.5], [f * 2.33, dec * 0.35, 0.3]]), at, r.range(0.12, 0.6) * ex(at, sec * 0.4)); } return o; };
def('glass', 0.6, (r) => fade(seq(1.4, [burst(0.4, r, 'hp', 2800, 0.7, 0.05), 0, 0.9], [shards(1.4, 46, 2300, 8200, 0.035, 0.22)(r), 0, 1]), 0.0004), { n: 3, ref: 7 });
def('pot', 0.6, (r) => fade(seq(1, [modes(0.2, [[620, 0.03, 1], [1240, 0.02, 0.6]], 0.08, r)], [burst(0.2, r, 'bp', 1800, 0.8, 0.03), 0, 0.8], [shards(1, 20, 900, 3600, 0.02, 0.18)(r), 0.02, 0.9]), 0.0004), { n: 2 });
def('tile', 0.6, (r) => fade(seq(1.1, [shards(1.1, 26, 700, 2400, 0.018, 0.25)(r)], [burst(0.4, r, 'bp', 900, 0.8, 0.06), 0, 0.7]), 0.0004), { n: 2 });
def('wood_break', 0.7, (r) => { const o = mk(0.9); for (let i = 0; i < 12; i++) { const at = i < 3 ? r.range(0, 0.03) : r.range(0, 0.4); mix(o, modes(0.2, [[r.range(260, 900), r.range(0.01, 0.04), 1], [r.range(1200, 2600), 0.012, 0.5]]), at, r.range(0.3, 1) * ex(at, 0.25)); mix(o, burst(0.05, r, 'hp', 1400, 0.7, 0.006), at, 0.5 * ex(at, 0.25)); } return fade(o, 0.0004); }, { n: 3, ref: 7 });
def('shoji', 0.55, (r) => { const o = mk(0.8); mix(o, gain(bq(noise(0.5, r), 'bp', (t) => 2400 + 2600 * t, 0.8), (t) => ex(t, 0.12) * (0.55 + 0.45 * Math.sin(t * 700 + Math.sin(t * 190) * 4))), 0, 1); mix(o, S.wood_break.make(r), 0.02, 0.45); return fade(o, 0.001); }, { n: 2 });
def('leaves', 0.35, (r) => { const o = mk(0.6); for (let i = 0; i < 40; i++) mix(o, burst(0.04, r, 'bp', r.range(2500, 7500), 1.5, 0.006), r.range(0, 0.4), r.range(0.1, 0.6)); return fade(o); }, { n: 3 });
def('can', 0.5, (r) => fade(modes(0.6, [[880, 0.05, 1], [1730, 0.07, 0.6], [2960, 0.05, 0.5], [420, 0.03, 0.5]], 0.08, r), 0.0004), { n: 2 });
def('crash', 0.8, (r) => fade(drive(seq(1.3, [thud(62, 0.14, 900, 0.09, 1200)(r), 0, 1.2], [modes(1.1, [[280, 0.12, 0.7], [610, 0.16, 0.6], [1130, 0.14, 0.4], [1870, 0.1, 0.35], [2990, 0.08, 0.25]], 0.1, r), 0.004, 0.8], [burst(0.9, r, 'bp', 2400, 0.6, 0.12), 0.01, 0.55], [shards(1.1, 14, 1500, 6000, 0.03, 0.25)(r), 0.05, 0.5]), 1.5), 0.0006), { n: 3, ref: 10 });
def('crash_light', 0.5, (r) => fade(seq(0.6, [thud(110, 0.05, 1300, 0.03, 1600)(r)], [modes(0.5, [[520, 0.06, 0.6], [1310, 0.07, 0.4], [2300, 0.04, 0.3]], 0.1, r), 0, 0.7])), { n: 3, ref: 6 });
def('explosion', 1, (r) => { const o = mk(3.2); add(o, 0, 1.2, (t) => Math.sin(TAU * (34 * t + 4.2 * (1 - ex(t, 0.09)))) * ex(t, 0.34) * 1.2); mix(o, burst(3, r, 'lp', (t) => 140 + 3600 * ex(t, 0.13), 0.7, 0.5), 0, 1.3); mix(o, gain(bq(brown(3, r), 'lp', 340, 0.7), (t) => ex(t, 0.8) * Math.min(1, t * 20)), 0.05, 1.6); for (let i = 0; i < 26; i++) mix(o, burst(0.08, r, 'bp', r.range(500, 3500), 1.4, 0.012), r.range(0.2, 2), r.range(0.05, 0.25)); return fade(drive(o, 1.9), 0.0006, 0.5); }, { n: 2, ref: 24, echo: 0.7 });
def('fire', 0.4, (r) => { const o = gain(bq(brown(3.3, r), 'lp', 520, 0.7), 0.9); for (let i = 0; i < 90; i++) mix(o, burst(0.03, r, 'bp', r.range(900, 5500), 2, 0.004), r.range(0, 3.2), r.range(0.1, 0.8)); return loopify(o); }, { loop: true, ref: 6 });

// ---- 飛び道具
def('gun_air', 0.5, (r) => fade(seq(0.35, [burst(0.3, r, 'bp', (t) => 900 + 3400 * ex(t, 0.02), 0.8, 0.035)], [modes(0.1, [[190, 0.02, 1]]), 0, 0.7], [modes(0.15, [[2700, 0.02, 0.3]]), 0.07, 0.6]), 0.0004), { n: 2, ref: 10, echo: 0.25 });
def('gun_shot', 1, (r) => { const o = mk(1.1); add(o, 0, 0.5, (t) => Math.sin(TAU * (52 * t + 2.6 * (1 - ex(t, 0.03)))) * ex(t, 0.09) * 1.1); mix(o, burst(1, r, 'lp', (t) => 300 + 9000 * ex(t, 0.035), 0.7, 0.09), 0, 1.3); mix(o, burst(0.02, r, 'hp', 3000, 0.7, 0.003), 0, 1); return fade(drive(o, 2.6), 0.0003, 0.2); }, { n: 2, ref: 26, echo: 1 });
def('reload', 0.45, (r) => fade(seq(0.55, [modes(0.15, [[1450, 0.02, 1], [2800, 0.015, 0.7]], 0.05, r), 0.02], [burst(0.12, r, 'bp', 2100, 1.2, 0.03), 0.06, 0.4], [modes(0.15, [[980, 0.025, 1], [2300, 0.02, 0.8]], 0.05, r), 0.28, 1.1]), 0.0005));
def('empty', 0.35, (r) => fade(modes(0.1, [[2200, 0.01, 1], [3900, 0.007, 0.6]], 0.05, r), 0.0004));
def('rocket', 0.5, (r) => fade(seq(1.1, [gain(bq(noise(1.05, r), 'bp', (t) => 1500 + 2600 * t, 1.1), (t) => Math.min(1, t * 40) * ex(t, 0.5)), 0, 0.6], [osc(1, (t) => 1700 + 1500 * t + 40 * Math.sin(t * 160), 'sin', (t) => 0.32 * Math.min(1, t * 30) * ex(t, 0.45)), 0.02]), 0.002, 0.15), { n: 2, ref: 10 });
def('firework', 0.95, (r) => { const o = mk(2.8); mix(o, S.explosion.make(r).subarray(0, SR), 0, 0.7); for (let i = 0; i < 90; i++) { const at = 0.35 + r.next() * 1.9; mix(o, burst(0.03, r, 'bp', r.range(2500, 8000), 2, 0.004), at, r.range(0.05, 0.4) * ex(at - 0.35, 0.8)); } return fade(o, 0.0005, 0.3); }, { ref: 40, echo: 0.8 });
def('sizzle', 0.4, (r) => gain(bq(noise(0.9, r), 'hp', 3800, 0.7), (t) => ex(t, 0.28) * (0.6 + 0.4 * Math.sin(t * 90 + 6 * Math.sin(t * 31)))), { n: 2 });

// ---- 戸・乗り物の小物
def('door', 0.5, (r) => { const o = mk(0.75); add(o, 0, 0.36, (t) => { const f = 260 + 240 * t + 24 * Math.sin(t * 44); return (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.02 * t)) * 0.16 * Math.sin(Math.PI * t / 0.36); }); mix(o, modes(0.3, [[140, 0.05, 1], [320, 0.03, 0.5], [900, 0.012, 0.4]], 0.05, r), 0.38, 1); return fade(o); }, { n: 2 });
def('door_slide', 0.5, (r) => { const o = mk(0.75), n = bq(noise(0.6, r), 'bp', 520, 0.9); mix(o, gain(n, (t) => Math.min(1, t * 16) * Math.min(1, (0.6 - t) * 14) * (0.55 + 0.45 * Math.sin(t * 150))), 0, 1); mix(o, modes(0.2, [[210, 0.04, 1], [520, 0.025, 0.6], [1300, 0.01, 0.4]], 0.05, r), 0.52, 0.95); return fade(o); }, { n: 2 });
def('car_door', 0.55, (r) => fade(seq(0.5, [modes(0.1, [[1700, 0.008, 0.5], [2900, 0.006, 0.4]], 0.05, r)], [modes(0.3, [[92, 0.06, 1], [190, 0.04, 0.6], [410, 0.02, 0.4]], 0.05, r), 0.06, 1.1], [burst(0.1, r, 'lp', 1800, 0.7, 0.012), 0.06, 0.6])), { n: 2 });
def('engine_start', 0.5, (r) => { const o = mk(1.3); for (let i = 0; i < 6; i++) add(o, 0.05 + i * 0.105, 0.1, (t) => (Math.sin(TAU * 96 * t) + 0.6 * Math.sin(TAU * 700 * t) * Math.sin(TAU * 48 * t)) * Math.sin(Math.PI * t / 0.1) * 0.6); mix(o, gain(bq(osc(0.6, (t) => 58 - 24 * t, 'saw'), 'lp', 420, 1), (t) => ex(t, 0.25) * Math.min(1, t * 40)), 0.68, 1.2); return fade(o, 0.003, 0.1); }, { ref: 5 });
const horn = (f, bright, sec = 0.9) => () => { const o = mk(sec); for (const k of f) mix(o, bq(osc(sec, k, 'saw'), 'lp', bright, 0.8), 0, 0.5); return gain(fade(o, 0.012, 0.05), 0.8); };
def('horn_car', 0.55, horn([416, 524], 2600), { ref: 12, rate: 0, seg: [0.2, 0.7] }); def('horn_kei', 0.5, horn([494], 3400), { ref: 11, rate: 0, seg: [0.2, 0.7] }); def('horn_truck', 0.65, horn([234, 278, 312], 1500, 1.2), { ref: 16, rate: 0, seg: [0.2, 0.7] });
def('horn_scooter', 0.45, horn([392], 2800, 0.9), { ref: 9, rate: 0, seg: [0.2, 0.7] }); def('horn_senior', 0.4, () => { const o = mk(0.55); for (const a of [0, 0.24]) add(o, a, 0.16, (t) => (Math.sin(TAU * 988 * t) + 0.3 * Math.sin(TAU * 2964 * t)) * Math.min(1, t * 200) * Math.min(1, (0.16 - t) * 120)); return o; }, { ref: 8, rate: 0 });
def('bell_bike', 0.45, (r) => fade(seq(0.9, [modes(0.8, [[2350, 0.16, 0.8], [3920, 0.13, 0.5], [5620, 0.08, 0.3]], 0.01, r)], [modes(0.8, [[2350, 0.2, 0.8], [3920, 0.13, 0.5], [5620, 0.08, 0.3]], 0.01, r), 0.1, 0.9]), 0.0004), { ref: 8 });
def('horn_train', 0.8, (r) => { const o = mk(2); for (const f of [311, 370, 466]) mix(o, bq(osc(2, (t) => f * (1 - 0.03 * ex(t, 0.06)), 'saw'), 'lp', 1700, 0.8), 0, 0.33); mix(o, bq(noise(2, r), 'bp', 1200, 0.8), 0, 0.06); return gain(o, (t) => Math.min(1, t * 14) * Math.min(1, (2 - t) * 4)); }, { ref: 40, echo: 0.6, rate: 0 });
def('skid', 0.36, (r) => { const o = mk(1.9); let p = 0, p2 = 0; const n = bq(noise(1.9, r), 'lp', 60, 0.7); for (let i = 0; i < o.length; i++) { const w = n[i] * 9000; p += (930 + w * 0.05) / SR; p2 += (1385 + w * 0.08) / SR; o[i] = Math.sin(TAU * p) * 0.5 + Math.sin(TAU * p2) * 0.34 + Math.sin(TAU * p * 2.99) * 0.12; } mix(o, bq(noise(1.9, r), 'bp', 1900, 0.8), 0, 0.5); return loopify(drive(o, 1.4)); }, { loop: true, ref: 8 });
def('skid_dirt', 0.3, (r) => { const o = gain(bq(noise(1.9, r), 'bp', 1100, 0.6), 0.8); for (let i = 0; i < 60; i++) mix(o, burst(0.02, r, 'bp', r.range(1500, 5000), 2, 0.003), r.range(0, 1.85), r.range(0.2, 0.7)); return loopify(o); }, { loop: true, ref: 7 });
def('roll_road', 0.22, (r) => loopify(gain(bq(bq(noise(2.6, r), 'lp', 850, 0.7), 'hp', 110, 0.7), 1)), { loop: true, ref: 5 });
def('wind_rush', 0.3, (r) => loopify(bq(bq(noise(3, r), 'bp', 620, 0.5), 'lp', 2200, 0.7)), { loop: true });

// ---- エンジン: 点火パルスの列。再生速度=回転数。1周期は整数回で継ぎ目なし
function engine(fire, cyl, reso, { sec = 1, dec = 0.35, air = 0.1, rough = 0.12, knock = 0, sub = 0.3 } = {}) {
  return (r) => {
    const N = Math.round(fire * sec / cyl) * cyl, L = Math.round(N / fire * SR), o = new Float32Array(L), T = L / N, amp = Array.from({ length: cyl }, () => r.range(0.75, 1.15));
    const nz = bq(noise(L / SR + 0.01, r), 'bp', 1500, 0.6);
    for (let k = 0; k < N; k++) { const a = amp[k % cyl] * (1 + r.sym(rough)), at = Math.round(k * T + r.sym(rough * 0.06) * T), kn = Math.round(T * 5);
      for (let i = 0; i < kn; i++) { const t = i / SR, x = i / T; let v = 0; for (const [f, g] of reso) v += Math.sin(TAU * f * t) * g; const e = Math.exp(-x / dec); let y = v * e * a + nz[(at + i + L) % L] * air * Math.exp(-x / 0.25) * a * 6; if (knock && x < 1.2) y += Math.sin(TAU * 2300 * t) * knock * ex(t, 0.0022) * r.range(0.5, 1); o[(at + i + L) % L] += y; } }
    if (sub) for (let i = 0; i < L; i++) o[i] += Math.sin(TAU * i / T) * sub + Math.sin(TAU * i / T / cyl * (cyl > 1 ? 1 : 0.5) * 1) * sub * 0.4 * (cyl > 1 ? 1 : 0);
    return drive(norm(o, 1), 1.5); };
}
def('eng_kei', 0.34, engine(48, 3, [[150, 1], [310, 0.6], [720, 0.25]], { air: 0.08 }), { loop: true, ref: 6 });
def('eng_sedan', 0.3, engine(52, 4, [[105, 1], [215, 0.5], [480, 0.15]], { air: 0.05, rough: 0.05 }), { loop: true, ref: 6 });
def('eng_moped', 0.34, engine(38, 1, [[260, 1], [590, 0.7], [1350, 0.4]], { dec: 0.2, air: 0.16, rough: 0.16, sub: 0.12 }), { loop: true, ref: 6 });
def('eng_diesel', 0.44, engine(26, 3, [[78, 1], [164, 0.7], [390, 0.35]], { dec: 0.3, air: 0.12, knock: 0.6, rough: 0.15 }), { loop: true, ref: 9 });
def('eng_combine', 0.46, (r) => { const o = engine(30, 4, [[92, 1], [205, 0.6], [470, 0.3]], { sec: 2, knock: 0.45, rough: 0.12 })(r), L = o.length; for (let k = 0; k < 18; k++) { const at = Math.round(k * L / 18); for (let i = 0; i < 1400; i++) o[(at + i) % L] += Math.sin(TAU * 840 * i / SR) * ex(i / SR, 0.006) * 0.5 + (r.next() * 2 - 1) * ex(i / SR, 0.012) * 0.3; } return o; }, { loop: true, ref: 11 });
def('eng_bus', 0.42, engine(30, 6, [[66, 1], [140, 0.7], [330, 0.25]], { dec: 0.4, air: 0.1, knock: 0.3, rough: 0.08 }), { loop: true, ref: 9 });
def('eng_dozer', 0.5, engine(24, 4, [[58, 1], [126, 0.8], [300, 0.4], [860, 0.14]], { dec: 0.35, air: 0.14, knock: 0.5 }), { loop: true, ref: 13 });
def('eng_sports', 0.4, engine(62, 8, [[170, 1], [350, 0.8], [820, 0.45], [1500, 0.2]], { dec: 0.45, air: 0.08, rough: 0.05 }), { loop: true, ref: 9 });
def('eng_electric', 0.26, () => { const L = SR, o = new Float32Array(L); for (let i = 0; i < L; i++) { const t = i / SR; o[i] = Math.sin(TAU * 210 * t) * 0.35 + Math.sin(TAU * 420 * t + 1.2 * Math.sin(TAU * 30 * t)) * 0.4 + Math.sin(TAU * 1260 * t + 0.8 * Math.sin(TAU * 60 * t)) * 0.18 + Math.sin(TAU * 2520 * t) * 0.06 + (((t * 60) % 1) - 0.5) * 0.12; } return o; }, { loop: true, ref: 5 });
def('eng_bike', 0.2, (r) => { const o = mk(1); for (let i = 0; i < 16; i++) mix(o, modes(0.03, [[3100, 0.004, 1], [5200, 0.003, 0.6]], 0.03, r), i / 16, i % 2 ? 0.6 : 1); return o; }, { loop: true, ref: 4 });
def('gallop', 0.55, (r) => { const o = mk(0.52); [[0, 0.7], [0.09, 0.85], [0.18, 1]].forEach(([a, g]) => { mix(o, thud(82, 0.045, 700, 0.025, 1300)(r), a, g); }); return loopFix(o); }, { loop: true, ref: 8 });
function loopFix(o) { return fade(o, 0.0005, 0.02); }

// ---- 大物ループ
def('siren', 0.4, () => { const P = 8, o = mk(P); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR, k = t < 4 ? 1 - ex(t, 0.95) : ex(t - 4, 1.35), f = 430 + 440 * k; p += f / SR; o[i] = (Math.sin(TAU * p) + 0.45 * Math.sin(TAU * p * 2) + 0.3 * Math.sin(TAU * p * 3) + 0.12 * Math.sin(TAU * p * 5)) * (0.5 + 0.5 * k); } return loopify(bq(o, 'bp', 1100, 0.6), 0.03); }, { loop: true, ref: 22, rate: 0 });
def('heli', 0.6, (r) => { const o = mk(1.3), n = bq(noise(1.3, r), 'lp', 900, 0.7); for (let i = 0; i < o.length; i++) { const x = (i / SR * 10) % 1, e = Math.exp(-x * 7); o[i] = n[i] * e * 1.2 + Math.sin(TAU * 62 * x * 0.1) * e * 1.4 + Math.sin(TAU * 640 * i / SR) * 0.05; } return loopify(o, 0.1); }, { loop: true, ref: 30 });
def('train', 0.7, (r) => { const o = mk(2.62); mix(o, bq(brown(2.62, r), 'lp', 380, 0.7), 0, 1.1); const e = engine(28, 6, [[62, 1], [150, 0.6]], { sec: 2.62, knock: 0.2 })(r); mix(o, e, 0, 0.4); for (const a of [0.1, 0.32, 1.35, 1.57]) { mix(o, modes(0.4, [[96, 0.06, 1], [420, 0.05, 0.5], [1500, 0.04, 0.25]], 0.05, r), a, 1); mix(o, burst(0.1, r, 'bp', 1400, 0.8, 0.02), a, 0.5); } return loopify(o, 0.12); }, { loop: true, ref: 26 });
def('crossing', 0.55, (r) => { const o = mk(0.92); [0, 0.46].forEach((a, i) => mix(o, modes(0.46, [[i ? 700 : 750, 0.17, 0.8], [i ? 1050 : 1125, 0.12, 0.5], [i ? 2100 : 2250, 0.05, 0.3]], 0, r), a, 1)); return fade(o, 0.001, 0.02); }, { loop: true, ref: 18, rate: 0 });
def('generator', 0.4, engine(44, 1, [[120, 1], [300, 0.5]], { knock: 0.2 }), { loop: true, ref: 5 });

// ---- 環境
def('rain', 0.5, (r) => { const o = gain(bq(noise(4.3, r), 'hp', 1100, 0.5), 0.35); for (let i = 0; i < 520; i++) mix(o, burst(0.018, r, 'bp', r.range(1400, 6500), 3, 0.003), r.range(0, 4.25), r.range(0.1, 0.55)); return loopify(o); }, { loop: true, bus: 'amb' });
def('river', 0.5, (r) => { const o = gain(bq(noise(5.3, r), 'bp', 620, 0.4), 0.5); for (let i = 0; i < 260; i++) { const f = r.range(280, 1300), at = r.range(0, 5.2); add(o, at, 0.07, (t) => Math.sin(TAU * (f * t + f * 4 * t * t)) * Math.sin(Math.PI * t / 0.07) * 0.14); } return loopify(o); }, { loop: true, bus: 'amb', ref: 14 });
def('rapids', 0.5, (r) => { const o = gain(bq(noise(5.7, r), 'bp', 950, 0.35), 0.55); mix(o, bq(noise(5.7, r), 'bp', 2600, 0.6), 0, 0.22); for (let i = 0; i < 150; i++) mix(o, burst(0.09, r, 'bp', r.range(350, 1500), 1.4, 0.03, 0.012), r.range(0, 5.55), r.range(0.1, 0.4)); return loopify(o); }, { loop: true, bus: 'amb', ref: 12 });   // 瀬・段の落ち込み
def('falls', 0.6, (r) => { const o = gain(bq(brown(6.1, r), 'lp', 420, 0.6), 1.1); mix(o, bq(noise(6.1, r), 'bp', 780, 0.35), 0, 0.5); mix(o, bq(noise(6.1, r), 'hp', 2400, 0.5), 0, 0.12); return loopify(gain(o, (t) => 0.9 + 0.1 * Math.sin(TAU * t / 5.85 * 7)), 0.25); }, { loop: true, bus: 'amb', ref: 22 });   // 大滝の轟き
def('waves', 0.55, (r) => { const P = 7.8, L = P * 2, o = bq(noise(L + 0.25, r), 'lp', 5200, 0.6), lo = bq(brown(L + 0.25, r), 'lp', 260, 0.7), hs = bq(noise(L + 0.25, r), 'hp', 2300, 0.5); const env = (t, a, b, c) => { let u = ((t + 1) % P) / P; u = u < a ? (u / a) ** 2 : Math.exp(-(u - a) * b); return c + (1 - c) * u; }; gain(o, (t) => 0.34 * env(t, 0.16, 5, 0.16)); mix(o, gain(lo, (t) => env(t, 0.12, 8, 0.15)), 0, 0.9); mix(o, gain(hs, (t) => env(t, 0.42, 3.2, 0.05)), 0, 0.2); return loopify(o, 0.25); }, { loop: true, bus: 'amb', ref: 30 });   // 寄せて砕け、引いてざわめく（周期は波と同じ7.8秒）
def('wind', 0.4, (r) => { const o = noise(7, r), y = bq(o, 'bp', (t) => 330 + 170 * Math.sin(TAU * t / 6.75 * 2) + 90 * Math.sin(TAU * t / 6.75 * 5), 0.9); return loopify(gain(y, (t) => 0.6 + 0.4 * Math.sin(TAU * t / 6.75 * 3)), 0.25); }, { loop: true, bus: 'amb' });
const semi = (f, am, k) => (r) => { const n = bq(noise(3.3, r), 'bp', f, k); return loopify(gain(n, (t) => 0.5 + 0.5 * Math.sin(TAU * am * t) * Math.sin(TAU * 7 * t))); };
def('cicada', 0.3, semi(5200, 92, 4), { loop: true, bus: 'amb' });   // ジージー
def('cicada_min', 0.36, (r) => { const o = mk(6.2); let at = 0.1; const call = (len, up) => { const n = Math.round(len * SR), a0 = Math.round(at * SR); let p = 0; for (let i = 0; i < n && a0 + i < o.length; i++) { const t = i / SR, k = i / n, f = 4100 + (up ? 180 : -260) * Math.sin(Math.PI * k); p += f / SR; const am = 0.5 + 0.5 * Math.sin(TAU * 105 * t); o[a0 + i] += Math.sin(TAU * p) * am * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 0.6; } at += len; }; for (let k = 0; k < 8; k++) { call(0.14, false); at += 0.02; call(0.34, true); at += 0.05; } call(1.4, false); return fade(o, 0.01, 0.1); }, { bus: 'amb', ref: 20, n: 1 });
def('higurashi', 0.4, (r) => { const o = mk(3.6); let at = 0, d = 0.115; for (let i = 0; i < 24; i++) { const g = Math.sin(Math.PI * Math.min(1, (i + 1) / 24)) ** 0.7; add(o, at, d, (t) => Math.sin(TAU * (4350 - i * 22) * t + 0.8 * Math.sin(TAU * 260 * t)) * Math.sin(Math.PI * t / d) ** 1.3 * g); at += d * 1.12; d *= 1.018; if (at > 3.4) break; } return reverb(o, 0.8, 0.5).subarray(0, SR * 4); }, { bus: 'amb', ref: 26 });
def('frogs', 0.34, (r) => { const o = mk(5.3); for (let k = 0; k < 13; k++) { const f = r.range(900, 2100), per = r.range(0.32, 0.6), off = r.next(), g = r.range(0.15, 0.6); for (let t0 = off * per; t0 < 5.1; t0 += per * r.range(0.95, 1.08)) add(o, t0, 0.15, (t) => Math.sin(TAU * f * t) * (0.5 + 0.5 * Math.sin(TAU * 54 * t)) * Math.sin(Math.PI * t / 0.15) * g); } return loopify(o); }, { loop: true, bus: 'amb' });
def('crickets', 0.24, (r) => { const o = mk(5.3); for (const [f, per, am, g] of [[4200, 0.62, 29, 0.6], [3750, 0.93, 22, 0.4], [4700, 1.27, 34, 0.35]]) for (let t0 = r.next() * per; t0 < 5; t0 += per) add(o, t0, per * 0.62, (t) => Math.sin(TAU * f * t) * Math.max(0, Math.sin(TAU * am * t)) * Math.sin(Math.PI * t / (per * 0.62)) * g); return loopify(o); }, { loop: true, bus: 'amb' });
const babbleBed = (sec, n, exc) => (r) => { const o = mk(sec); for (let k = 0; k < n; k++) { const f0 = r.range(110, 270) * exc; let at = r.next() * 0.4; while (at < sec - 0.4) { const V = VOWEL['aiueo'[r.int(0, 4)]], d = r.range(0.09, 0.26) * exc, g = r.range(0.15, 0.5), x = osc(d, (t) => f0 * (1 + 0.12 * Math.sin(t * 11 + k)), 'saw'); mix(o, gain(formant(x, V), (t) => Math.sin(Math.PI * t / d)), at, g); at += d + (r.next() < 0.18 ? r.range(0.2, 0.7) : 0.01); } } return o; };
def('crowd', 0.34, (r) => loopify(mix(babbleBed(5.3, 16, 1)(r), bq(noise(5.3, r), 'bp', 700, 0.5), 0, 0.12)), { loop: true, bus: 'amb', ref: 16 });
def('cheer', 0.6, (r) => { const o = babbleBed(3.2, 24, 1.45)(r); mix(o, bq(noise(3.2, r), 'bp', 1500, 0.5), 0, 0.7); for (let i = 0; i < 90; i++) mix(o, burst(0.03, r, 'bp', r.range(900, 2200), 1.2, 0.006), r.range(0.2, 3), 0.5); return gain(o, (t) => Math.min(1, t * 3) * Math.min(1, (3.2 - t) * 0.6)); }, { ref: 22 });
def('gasp', 0.45, (r) => { const o = mk(0.9); for (let k = 0; k < 9; k++) { const f = r.range(170, 330), d = r.range(0.35, 0.6); mix(o, gain(formant(osc(d, (t) => f * (1 + 0.5 * t), 'saw'), VOWEL[k % 2 ? 'o' : 'e']), (t) => Math.sin(Math.PI * t / d)), r.range(0, 0.15), 0.5); } return fade(o); }, { n: 2, ref: 12 });

// ---- 生き物
const bird = (f0, notes) => (r) => { const o = mk(1.5); let at = 0; for (const [df, d, tr] of notes) { add(o, at, d, (t) => Math.sin(TAU * (f0 + df) * t + tr * Math.sin(TAU * 38 * t)) * Math.sin(Math.PI * t / d)); at += d + 0.04; } return o; };
def('bird_a', 0.2, bird(2600, [[0, 0.5, 0.4], [900, 0.12, 5], [1300, 0.1, 6], [400, 0.24, 9]]), { bus: 'amb', ref: 20, n: 1, rate: 0.12 });   // ホー…ケキョ風
def('bird_b', 0.18, bird(4300, [[0, 0.07, 4], [-300, 0.07, 4], [200, 0.07, 4], [0, 0.07, 4], [-500, 0.1, 3]]), { bus: 'amb', ref: 16, rate: 0.15 });
def('crow', 0.36, (r) => { const o = mk(1.5); [0, 0.55].forEach((a) => { const d = 0.38, x = osc(d, (t) => 470 + 90 * Math.sin(Math.PI * t / d) + 40 * Math.sin(t * 420), 'saw'); mix(x, noise(d, r), 0, 0.35); mix(o, gain(formant(x, [1150, 1750, 3000], [5, 6, 7]), (t) => Math.sin(Math.PI * Math.min(1, t / d)) ** 0.6), a, 1); }); return o; }, { bus: 'amb', ref: 30, echo: 0.3 });
def('dog', 0.5, (r) => { const o = mk(0.75); [0, 0.36].forEach((a) => { const d = 0.17, x = osc(d, (t) => 330 + 260 * ex(t, 0.05) - 500 * t, 'saw'); mix(x, noise(d, r), 0, 0.4); mix(o, gain(formant(x, [720, 1400, 2700], [4, 5, 6]), (t) => Math.min(1, t * 90) * Math.sin(Math.PI * Math.min(1, t / d)) ** 0.5), a, 1); }); return fade(o); }, { n: 3, ref: 10, rate: 0.1 });
def('cat', 0.4, () => { const d = 0.75, x = osc(d, (t) => 560 + 260 * Math.sin(Math.PI * (t / d) ** 0.7), 'saw'); return fade(gain(formantSweep(x, [420, 1900, 2900], [980, 1500, 2700]), (t) => Math.sin(Math.PI * t / d) ** 0.7), 0.02, 0.05); }, { ref: 7, rate: 0.12 });
function formantSweep(x, A, B) { const y = new Float32Array(x.length), d = x.length / SR; A.forEach((f, i) => { const c = bq(Float32Array.from(x), 'bp', (t) => f + (B[i] - f) * Math.sin(Math.PI * t / d), 7); for (let k = 0; k < y.length; k++) y[k] += c[k] * [1, 0.6, 0.3][i] * 3; }); return y; }
def('chicken', 0.36, (r) => { const o = mk(1); for (let k = 0; k < 4; k++) { const d = k === 3 ? 0.26 : 0.07, x = osc(d, (t) => (k === 3 ? 620 : 480) + 220 * Math.sin(Math.PI * t / d), 'saw'); mix(o, gain(formant(x, [900, 1700, 3200], [5, 6, 7]), (t) => Math.sin(Math.PI * t / d)), k * 0.15 + r.range(0, 0.02), k === 3 ? 1 : 0.6); } return o; }, { n: 2, ref: 8, rate: 0.1 });
def('rooster', 0.5, () => { const o = mk(2.1); [[0, 0.18, 620], [0.22, 0.14, 700], [0.4, 0.3, 860], [0.74, 1.1, 780]].forEach(([a, d, f]) => mix(o, gain(formant(osc(d, (t) => f + 170 * Math.sin(Math.PI * t / d) - 130 * t, 'saw'), [1000, 1900, 3300], [5, 6, 7]), (t) => Math.sin(Math.PI * t / d) ** 0.5), a, 1)); return o; }, { ref: 40, echo: 0.4 });
def('horse', 0.5, () => { const d = 1.3, x = osc(d, (t) => 950 * ex(t, 1.2) + 90 * Math.sin(TAU * 9 * t), 'saw'); return fade(gain(formant(x, [900, 1700, 2900], [3, 4, 5]), (t) => Math.min(1, t * 12) * (1 - t / d) * (0.65 + 0.35 * Math.sin(TAU * 9 * t))), 0.01, 0.1); }, { ref: 14, rate: 0.08 });
def('boar', 0.5, (r) => { const d = 0.6, x = osc(d, (t) => 82 + 30 * Math.sin(t * 23), 'saw'); mix(x, noise(d, r), 0, 0.6); return fade(gain(formant(x, [420, 900, 1900], [4, 5, 6]), (t) => Math.sin(Math.PI * t / d) * (0.6 + 0.4 * Math.sin(TAU * 26 * t))), 0.01, 0.05); }, { n: 2, ref: 10, rate: 0.1 });
def('monkey', 0.45, () => { const o = mk(0.9); [0, 0.22, 0.42].forEach((a) => mix(o, gain(formant(osc(0.17, (t) => 780 + 900 * t * 6 * (t < 0.08 ? 1 : 0.4), 'saw'), [1200, 2300, 3500], [4, 5, 6]), (t) => Math.sin(Math.PI * t / 0.17)), a, 1)); return o; }, { ref: 14, rate: 0.12 });
def('cow', 0.5, () => { const d = 1.6, x = osc(d, (t) => 118 + 26 * Math.sin(Math.PI * t / d), 'saw'); return fade(gain(formantSweep(x, [300, 700, 2200], [620, 1000, 2400]), (t) => Math.min(1, t * 6) * Math.min(1, (d - t) * 4)), 0.02, 0.1); }, { ref: 18, rate: 0.08 });

// ---- 鳴り物
def('taiko', 0.8, (r) => fade(drive(seq(1.2, [(() => { const o = mk(1.1); return add(o, 0, 1.1, (t) => Math.sin(TAU * (63 * t + 1.5 * (1 - ex(t, 0.035)))) * ex(t, 0.24) + 0.35 * Math.sin(TAU * 108 * t) * ex(t, 0.12)); })()], [burst(0.1, r, 'lp', 1600, 0.7, 0.012), 0, 0.6]), 1.4), 0.0008, 0.1), { n: 2, ref: 16 });
def('hyoshigi', 0.6, (r) => reverb(fade(modes(0.4, [[1880, 0.05, 1], [2750, 0.035, 0.7], [4600, 0.015, 0.3]], 0.01, r), 0.0003), 0.7, 0.25), { ref: 14 });
def('temple_bell', 0.7, () => modes(7, [[104, 3, 0.8], [209, 2.2, 0.7], [211.5, 2.1, 0.5], [288, 1.5, 0.45], [431, 1, 0.3], [640, 0.6, 0.25], [1180, 0.15, 0.2]]), { ref: 50, echo: 0.4, rate: 0 });
def('suzu', 0.45, (r) => { const o = mk(1.3); for (let i = 0; i < 26; i++) mix(o, modes(0.2, [[r.range(1900, 3800), 0.03, 1], [r.range(4200, 7600), 0.02, 0.6]]), r.range(0, 1) ** 1.3, r.range(0.2, 0.8)); return fade(o); }, { n: 2, ref: 10 });
def('clap', 0.5, (r) => fade(seq(0.3, [burst(0.2, r, 'bp', 1250, 1, 0.02)], [burst(0.1, r, 'bp', 2300, 1.2, 0.01), 0.004, 0.7]), 0.0004), { n: 3, ref: 8 });
def('chime_note', 0.6, () => modes(1.6, [[mtof(72), 0.5, 1]]), { ref: 60 });

// ---- 画面・お金
const tone = (f, d, dec, g = 1, h2 = 0.25) => { const o = mk(d); return add(o, 0, d, (t) => (Math.sin(TAU * f * t) + h2 * Math.sin(TAU * f * 2.01 * t)) * ex(t, dec) * g * Math.min(1, t * 600)); };
const uiDef = (id, v, make) => def(id, v, make, { bus: 'ui', rate: 0 });
uiDef('ui_move', 0.22, (r) => modes(0.09, [[1250, 0.012, 1], [2600, 0.007, 0.5]]));
uiDef('ui_ok', 0.36, () => seq(0.4, [modes(0.2, [[840, 0.03, 1], [1900, 0.015, 0.5]])], [modes(0.3, [[1260, 0.05, 1], [2700, 0.02, 0.4]]), 0.055]));
uiDef('ui_cancel', 0.32, () => seq(0.3, [modes(0.2, [[760, 0.03, 1]])], [modes(0.2, [[500, 0.04, 1]]), 0.055]));
uiDef('ui_open', 0.34, (r) => seq(0.4, [burst(0.3, r, 'bp', (t) => 900 + 5000 * t, 0.9, 0.06, 0.03), 0, 0.5], [modes(0.2, [[300, 0.03, 1], [900, 0.012, 0.5]]), 0.08, 0.8]));
uiDef('ui_deny', 0.34, () => seq(0.36, [bq(osc(0.12, 185, 'sqr', (t) => Math.min(1, (0.12 - t) * 60)), 'lp', 1400)], [bq(osc(0.16, 150, 'sqr', (t) => Math.min(1, (0.16 - t) * 60)), 'lp', 1300), 0.15]));
uiDef('notify', 0.36, () => seq(0.9, [tone(1175, 0.5, 0.12)], [tone(1568, 0.7, 0.2), 0.1]));
uiDef('coin', 0.4, () => seq(0.7, [modes(0.6, [[2640, 0.09, 1], [4180, 0.08, 0.6], [6300, 0.05, 0.3]])], [modes(0.6, [[2790, 0.12, 1], [4420, 0.09, 0.6]]), 0.07, 0.8]));
uiDef('buy', 0.46, (r) => seq(0.9, [modes(0.2, [[420, 0.02, 1], [1700, 0.015, 0.6]])], [modes(0.7, [[2200, 0.16, 1], [3330, 0.14, 0.7], [5210, 0.08, 0.3]]), 0.12, 0.9], [burst(0.1, r, 'bp', 2500, 1, 0.02), 0.05, 0.4]));
uiDef('stamp', 0.7, (r) => seq(0.5, [thud(78, 0.08, 800, 0.03, 1400)(r)], [burst(0.12, r, 'bp', 1500, 0.8, 0.02), 0.002, 0.5]));
uiDef('star_up', 0.42, () => seq(0.7, [bq(osc(0.6, (t) => (t % 0.2 < 0.1 ? 740 : 932), 'sqr', (t) => Math.min(1, (0.6 - t) * 12)), 'lp', 2400), 0, 0.6]));
uiDef('star_clear', 0.36, () => seq(1.1, [tone(784, 0.5, 0.14)], [tone(988, 0.5, 0.14), 0.1], [tone(1175, 0.8, 0.26), 0.2]));
uiDef('checkpoint', 0.4, () => seq(0.6, [tone(880, 0.3, 0.09)], [tone(1319, 0.5, 0.14), 0.07]));
uiDef('collect', 0.44, () => seq(1.2, ...[72, 76, 79, 84].map((m, i) => [pluckSafe(mtof(m), i), i * 0.07, 0.8])));
const pluckSafe = (f, i) => { const o = mk(0.9); return add(o, 0, 0.9, (t) => (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 3 * t) * ex(t, 0.05)) * ex(t, 0.22) * Math.min(1, t * 700)); };
uiDef('tick', 0.3, () => modes(0.08, [[1900, 0.008, 1], [3400, 0.005, 0.5]]));
uiDef('shutter', 0.5, (r) => seq(0.35, [burst(0.05, r, 'bp', 3200, 1, 0.008)], [burst(0.12, r, 'bp', 1800, 1, 0.02), 0.09, 0.8], [modes(0.1, [[900, 0.012, 1]]), 0.09, 0.5]));
uiDef('phone_ring', 0.34, () => { const o = mk(1.6); for (let i = 0; i < 16; i++) { const m = [76, 83, 79, 83, 74, 81, 78, 81][i % 8]; add(o, i * 0.09, 0.09, (t) => Math.sign(Math.sin(TAU * mtof(m) * t)) * 0.3 * ex(t, 0.05)); } return bq(o, 'lp', 5200, 0.7); });
uiDef('phone_key', 0.28, () => { const o = mk(0.1); return add(o, 0, 0.09, (t) => (Math.sin(TAU * 770 * t) + Math.sin(TAU * 1336 * t)) * 0.4 * Math.min(1, t * 300) * Math.min(1, (0.09 - t) * 200)); });
uiDef('phone_call', 0.3, () => { const o = mk(2); return add(o, 0, 1, (t) => Math.sin(TAU * 400 * t) * (0.6 + 0.4 * Math.sin(TAU * 16 * t)) * Math.min(1, t * 60) * Math.min(1, (1 - t) * 60)); });
uiDef('radio_tune', 0.32, (r) => { const o = bq(noise(0.55, r), 'bp', (t) => 1200 + 1700 * Math.sin(t * 17), 1.4); add(o, 0.1, 0.3, (t) => Math.sin(TAU * (600 + 2600 * t) * t) * 0.25); return gain(o, (t) => Math.min(1, t * 40) * Math.min(1, (0.55 - t) * 8)); });
// ウメの声（息・気合・悲鳴）
const grunt = (f0, f1, len, v, breath) => (r) => { const x = osc(len, (t) => (f0 + (f1 - f0) * t / len) * (1 + 0.04 * Math.sin(t * 160)), 'saw'); mix(x, noise(len, r), 0, breath); return fade(gain(formant(x, VOWEL[v].map((q) => q * 1.06), [5, 7, 9]), (t) => Math.min(1, t * 50) * Math.min(1, (len - t) * 12))); };
def('ume_effort', 0.34, (r) => grunt(r.range(190, 235), r.range(150, 180), r.range(0.16, 0.24), r.pick(['n', 'u', 'e']), 0.45)(r), { n: 4, ref: 5, bus: 'voice' });
def('ume_ugh', 0.5, (r) => grunt(r.range(260, 310), r.range(150, 180), r.range(0.3, 0.45), r.pick(['a', 'o', 'u']), 0.3)(r), { n: 3, ref: 6, bus: 'voice' });
def('cloth', 0.3, (r) => fade(gain(bq(noise(0.32, r), 'bp', (t) => 900 + 1400 * Math.sin(t * 9), 0.8), (t) => Math.sin(Math.PI * t / 0.32) ** 1.5)), { n: 3 });
def('boost', 0.6, (r) => fade(seq(0.9, [gain(bq(noise(0.9, r), 'bp', (t) => 400 + 3200 * t, 1), (t) => Math.min(1, t * 30) * Math.exp(-t / 0.35))], [osc(0.8, (t) => 180 + 620 * t, 'saw', (t) => 0.22 * Math.min(1, t * 30) * Math.exp(-t / 0.3)), 0])), { n: 2, ref: 8 });
def('eat', 0.45, (r) => { const o = mk(0.9); for (let i = 0; i < 4; i++) mix(o, burst(0.1, r, 'bp', r.range(900, 2200), 1, 0.022), i * 0.2, r.range(0.6, 1)); return fade(o); }, { n: 2 });
def('drink', 0.4, () => { const o = mk(1); for (let i = 0; i < 4; i++) add(o, i * 0.23, 0.12, (t) => Math.sin(TAU * (260 * t + 900 * t * t)) * Math.sin(Math.PI * t / 0.12)); return o; });
def('pull', 0.6, (r) => fade(seq(0.8, [gain(bq(noise(0.4, r), 'bp', (t) => 300 + 900 * t * 2.5, 1.4), (t) => t / 0.4), 0, 0.7], [(() => { const o = mk(0.2); return add(o, 0, 0.2, (t) => Math.sin(TAU * (190 * t + 1500 * t * t)) * ex(t, 0.05)); })(), 0.38, 1.1], [burst(0.3, r, 'lp', 1300, 0.7, 0.06), 0.4, 0.5])), { n: 2 });
def('whistle', 0.5, () => gain(osc(0.75, (t) => 2850 + 130 * Math.sign(Math.sin(TAU * 34 * t)), 'sin'), (t) => Math.min(1, t * 60) * Math.min(1, (0.75 - t) * 20) * 0.9), { ref: 20 });
def('paper', 0.35, (r) => { const o = mk(0.4); for (let i = 0; i < 14; i++) mix(o, burst(0.05, r, 'bp', r.range(2200, 6000), 1.2, 0.01), r.range(0, 0.28), r.range(0.2, 0.8)); return fade(o); }, { n: 2 });
def('dizzy', 0.3, () => { const o = mk(1.4); [84, 88, 91, 96, 91, 88].forEach((m, i) => add(o, i * 0.2, 0.3, (t) => Math.sin(TAU * mtof(m) * t + 0.6 * Math.sin(TAU * 7 * t)) * ex(t, 0.09) * 0.7)); return o; }, { rate: 0.05 });

export const SFX = S;
/** 他担当が呼びそうな別名 → 正式ID */
export const ALIAS = {
  confirm: 'ui_ok', throw: 'whoosh', crash_small: 'crash_light', cuffs: 'reload',
  hit: 'punch', thud: 'punch', hit_punch: 'punch', hit_flesh: 'punch', hit_kick: 'kick', hit_cane: 'hit_wood', cane: 'hit_wood', fall: 'body_fall', knockdown: 'body_fall', swing: 'whoosh', swoosh: 'whoosh', swing_heavy: 'whoosh_heavy',
  shotgun: 'gun_shot', gunshot: 'gun_shot', shot: 'gun_shot', gun_shotgun: 'gun_shot', airgun: 'gun_air', gun_airgun: 'gun_air', gun: 'gun_shot', rocket_launch: 'rocket', dryfire: 'empty', click: 'empty', explode: 'explosion', boom: 'explosion', bang: 'explosion',
  glass_break: 'glass', break_glass: 'glass', break_wood: 'wood_break', break_shoji: 'shoji', break_tile: 'tile', break_pot: 'pot', break: 'wood_break', wood: 'wood_break', metal: 'hit_metal', crash_heavy: 'crash', impact: 'crash_light', bump: 'crash_light',
  door_open: 'door', door_close: 'door', slide: 'door_slide', slide_door: 'door_slide', fusuma: 'door_slide', enter_car: 'car_door', exit_car: 'car_door', cardoor: 'car_door', horn: 'horn_car', honk: 'horn_car', bell: 'bell_bike', bicycle_bell: 'bell_bike', train_horn: 'horn_train',
  cash: 'buy', money: 'coin', yen: 'coin', pickup: 'coin', item: 'collect', get: 'collect', jingle: 'collect', ok: 'ui_ok', select: 'ui_ok', cancel: 'ui_cancel', error: 'ui_deny', deny: 'ui_deny', ng: 'ui_deny', open: 'ui_open', notice: 'notify', alert: 'star_up', wanted: 'star_up', hanko: 'stamp',
  crash_big: 'crash', horn_big: 'horn_truck', count: 'tick', mission_pass: 'j_victory', mission_fail: 'j_fail', mission_start: 'j_start', fanfare: 'j_fanfare', chime: 'j_chime',
  hit_heavy: 'kick', hit_light: 'punch', body_hit: 'body_fall', metal_hit: 'hit_metal', whoosh_big: 'whoosh_heavy', denture_bite: 'clack', denture_catch: 'clack', geta_hit: 'geta', splash_hot: 'sizzle', grab: 'cloth', step_hard: 'step_asphalt', step_soft: 'step_dirt', step_wet: 'step_water', step_mud: 'step_paddy', step_wood: 'step_floor',
  neigh: 'horse', horse_neigh: 'horse', hoof: 'gallop', inoshishi: 'boar', saru: 'monkey', bark: 'dog', meow: 'cat', neko: 'cat', inu: 'dog', niwatori: 'chicken', karasu: 'crow', bird: 'bird_a', shishi: 'boar',
  crowd_cheer: 'cheer', applause: 'cheer', scream: 'gasp', shock: 'gasp', helicopter: 'heli', kan: 'crossing', fumikiri: 'crossing', soup: 'sizzle', soup_hit: 'sizzle', water: 'splash', swim: 'step_water', dentures: 'clack', teeth: 'clack', wind_loop: 'wind', drum: 'taiko', gong: 'temple_bell', kane: 'temple_bell', bell_big: 'temple_bell', rin: 'suzu', saisen: 'coin', kashiwade: 'clap',
  dig: 'step_dirt', farm: 'step_dirt', harvest: 'pull', daikon_pull: 'pull', photo: 'shutter', camera: 'shutter', ring: 'phone_ring', stun: 'dizzy', countdown: 'tick', start: 'whistle', goal: 'checkpoint', firework_launch: 'rocket', hanabi: 'firework', gateball: 'ball_hit', ball: 'ball_hit', skid_loop: 'skid', tire: 'skid', brake: 'skid', repair: 'hit_metal', page: 'paper', kairanban: 'paper', sleep: 'suzu',
};
export const resolve = (id) => (S[id] || /^j_/.test(id) ? id : ALIAS[id] || null);
const cache = new Map();
/** 波形を得る（初回だけ合成） */
export function render(id, variant, rngFor) { const k = id + '#' + variant; let b = cache.get(k); if (!b) { const d = S[id], x = d.make(rngFor('sfx:' + k)); b = norm(x === undefined ? mk(0.1) : x, d.peak); cache.set(k, b); } return b; }
export const isRendered = (id, v) => cache.has(id + '#' + v);
export const forget = (id, v) => cache.delete(id + '#' + v);
