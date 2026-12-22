// 楽器: (midi, sec, r) -> Float32Array。全部計算で鳴らす。
import { SR, TAU, mk, add, mix, gain, drive, fade, bq, noise, burst, modes, osc, pluck, reverb, formant, VOWEL, mtof, norm } from './dsp.js';
const ex = (t, d) => Math.exp(-t / d);
const adsr = (len, a, r) => (t) => Math.min(1, t / a) * Math.min(1, Math.max(0, (len - t) / r));
const sus = (sec, tail) => sec + tail;
const vib = (f, rate, depth, delay) => (t) => f * (1 + depth * Math.min(1, Math.max(0, (t - delay) * 3)) * Math.sin(TAU * rate * t));
const saws = (L, f, det, n) => { const o = mk(L); for (let i = 0; i < n; i++) { const k = 1 + det * (i - (n - 1) / 2); mix(o, osc(L, typeof f === 'function' ? (t) => f(t) * k : f * k, 'saw'), 0, 1 / n); } return o; };

export const INST = {
  shami: (m, s, r) => { const f = mtof(m), x = pluck(Math.min(1.1, s + 0.5), f, r, { bright: 0.93, dec: 0.55, sawari: 1, pos: 0.07, hard: 0.95 }); mix(x, burst(0.05, r, 'bp', 780, 1.2, 0.011), 0, 0.75); mix(x, modes(0.08, [[210, 0.014, 0.35]]), 0); return fade(bq(x, 'pk', 2300, 1, 5), 0.0004, 0.08); },
  koto: (m, s, r) => fade(pluck(Math.max(1.3, Math.min(2.4, s + 1.2)), mtof(m), r, { bright: 0.72, dec: 1.9, pos: 0.2, hard: 0.7 }), 0.0006, 0.2),
  gtr: (m, s, r) => fade(bq(pluck(Math.min(2, s + 0.7), mtof(m), r, { bright: 0.5, dec: 1.5, pos: 0.24, hard: 0.35 }), 'lp', 3800), 0.001, 0.15),
  surf: (m, s, r) => { const x = pluck(Math.min(1.2, s + 0.35), mtof(m), r, { bright: 0.95, dec: 1.1, pos: 0.1, hard: 0.95 }); return fade(reverb(drive(bq(x, 'pk', 2800, 0.9, 6), 1.6), 0.7, 0.45, 0.2), 0.0005, 0.2); },
  bass: (m, s, r) => { const f = mtof(m), L = s + 0.12, x = pluck(L, f, r, { bright: 0.42, dec: 1.1, pos: 0.2, hard: 0.5 }); add(x, 0, L, (t) => Math.sin(TAU * f * t) * 0.35 * ex(t, 0.6)); return gain(bq(x, 'lp', 1900), adsr(L, 0.002, 0.08)); },
  pizz: (m, s, r) => fade(pluck(0.6, mtof(m), r, { bright: 0.35, dec: 0.32, pos: 0.3, hard: 0.4 }), 0.0008, 0.1),
  harpsi: (m, s, r) => { const f = mtof(m), L = s + 0.35, x = pluck(L, f, r, { bright: 0.98, dec: 1.4, pos: 0.05, hard: 1 }); mix(x, pluck(L, f * 2, r, { bright: 0.95, dec: 0.9, pos: 0.06, hard: 1 }), 0, 0.35); return gain(x, adsr(L, 0.0006, 0.3)); },
  shaku: (m, s, r) => { const f = mtof(m), L = sus(s, 0.12), fr = (t) => vib(f, 5.1, 0.012, 0.35)(t) * (1 - 0.05 * ex(t, 0.045)), x = osc(L, fr, 'sin', 0.9); mix(x, osc(L, (t) => fr(t) * 2, 'sin', (t) => 0.28 + 0.1 * Math.sin(TAU * 5.1 * t))); mix(x, osc(L, (t) => fr(t) * 3, 'sin', 0.1)); mix(x, bq(noise(L, r), 'bp', f * 2, 2.2), 0, 0.55); mix(x, burst(0.12, r, 'bp', f * 3, 1.5, 0.03), 0, 0.5); return gain(x, (t) => adsr(L, 0.05, 0.14)(t) * (0.85 + 0.15 * Math.sin(TAU * 5.1 * t - 1))); },
  fue: (m, s, r) => { const f = mtof(m), L = sus(s, 0.06), fr = vib(f, 6, 0.008, 0.2), x = osc(L, fr, 'sin', 0.9); mix(x, osc(L, (t) => fr(t) * 2, 'sin', 0.22)); mix(x, osc(L, (t) => fr(t) * 3, 'sin', 0.08)); mix(x, bq(noise(L, r), 'bp', f * 1.5, 1.5), 0, 0.2); return gain(x, adsr(L, 0.022, 0.07)); },
  trumpet: (m, s) => { const f = mtof(m), L = sus(s, 0.07), x = osc(L, (t) => vib(f, 5.6, 0.01, 0.25)(t) * (1 - 0.03 * ex(t, 0.03)), 'saw'); return gain(bq(x, 'lp', (t) => f * (1.5 + 5.5 * Math.min(1, t * 22) * (0.7 + 0.3 * ex(t, 0.3))), 0.9), adsr(L, 0.02, 0.08)); },
  brass: (m, s) => { const f = mtof(m), L = sus(s, 0.06); return drive(gain(bq(saws(L, (t) => f * (1 - 0.04 * ex(t, 0.025)), 0.007, 3), 'lp', (t) => 700 + 4200 * ex(t, 0.16) * Math.min(1, t * 60), 0.8), adsr(L, 0.012, 0.07)), 1.4); },
  strings: (m, s) => { const f = mtof(m), L = sus(s, 0.3); return gain(bq(saws(L, vib(f, 5.3, 0.005, 0.2), 0.0055, 4), 'lp', Math.min(5200, f * 6 + 900), 0.6), adsr(L, 0.12, 0.34)); },
  violin: (m, s) => { const f = mtof(m), L = sus(s, 0.1), x = saws(L, vib(f, 5.7, 0.007, 0.12), 0.002, 2); bq(x, 'pk', 460, 1.4, 5); bq(x, 'pk', 2700, 1.2, 4); return gain(bq(x, 'lp', 6000, 0.6), adsr(L, 0.045, 0.12)); },
  cello: (m, s) => { const f = mtof(m), L = sus(s, 0.12), x = saws(L, vib(f, 5.2, 0.006, 0.15), 0.002, 2); bq(x, 'pk', 230, 1.2, 5); return gain(bq(x, 'lp', 2600, 0.6), adsr(L, 0.05, 0.14)); },
  accord: (m, s) => { const f = mtof(m), L = sus(s, 0.08), x = mk(L); for (const d of [0.996, 1, 1.0045]) mix(x, osc(L, f * d, 'sqr'), 0, 0.33); mix(x, osc(L, f * 2, 'saw'), 0, 0.2); return gain(bq(x, 'lp', 3400, 0.7), adsr(L, 0.03, 0.08)); },
  piano: (m, s, r) => { const f = mtof(m), L = Math.min(2.4, s + 0.5), l = []; for (let k = 1; k < 9; k++) if (f * k < 9000) l.push([f * k * (1 + 0.0004 * k * k), (1.3 / (1 + m / 90)) / (k ** 0.65), 0.9 / k ** 1.15]); const x = modes(L, l); mix(x, burst(0.03, r, 'bp', 1800, 1, 0.006), 0, 0.12); return gain(x, adsr(L, 0.002, 0.25)); },
  marimba: (m, s) => fade(modes(0.8, [[mtof(m), 0.2, 1], [mtof(m) * 3.93, 0.05, 0.35], [mtof(m) * 9.2, 0.015, 0.15]]), 0.0008, 0.05),
  chime: (m, s) => { const f = mtof(m), L = Math.max(1.6, s + 1.2), o = mk(L); return add(o, 0, L, (t) => (Math.sin(TAU * f * t + 1.1 * ex(t, 0.35) * Math.sin(TAU * f * 3.01 * t)) + 0.3 * Math.sin(TAU * f * 2 * t)) * ex(t, 0.75) * Math.min(1, t * 200)); },
  // こぶし付きの歌声（母音だけ）
  utai: (m, s, r) => { const f = mtof(m), L = sus(s, 0.1), v = 'aoeau'[m % 5], x = osc(L, (t) => { const k = s > 0.5 ? Math.min(1, Math.max(0, (t - 0.22) * 3)) : 0; const kob = s > 0.8 ? 0.055 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - s * 0.55) / 0.16))) : 0; return f * (1 - 0.06 * ex(t, 0.05) + 0.021 * k * Math.sin(TAU * 5.4 * t) + kob); }, 'saw'); mix(x, noise(L, r), 0, 0.05); const y = formant(x, VOWEL[v], [7, 9, 11], [1, 0.7, 0.45]); mix(y, bq(Float32Array.from(x), 'lp', 420), 0, 0.5); return gain(y, adsr(L, 0.045, 0.12)); },
  sbass: (m, s) => { const f = mtof(m), L = s + 0.03; return drive(gain(bq(osc(L, f, 'saw'), 'lp', (t) => 130 + 1300 * ex(t, 0.1), 2.2), adsr(L, 0.003, 0.03)), 1.6); },
  stab: (m, s) => { const f = mtof(m), L = 0.34; return gain(bq(saws(L, f, 0.009, 3), 'lp', (t) => 500 + 4200 * ex(t, 0.07), 1.6), (t) => ex(t, 0.13) * Math.min(1, (L - t) * 40)); },
};
// 打楽器: 名前 -> r => 波形
const kakegoe = (f0, f1, len, v) => (r) => { const x = osc(len, (t) => f0 + (f1 - f0) * (t / len), 'saw'); mix(x, noise(len, r), 0, 0.18); return gain(formant(x, VOWEL[v], [5, 7, 9]), (t) => Math.min(1, t * 45) * Math.min(1, (len - t) * 14)); };
export const DRUM = {
  kick: () => { const o = mk(0.35); add(o, 0, 0.35, (t) => Math.sin(TAU * (48 * t + 3.4 * (1 - ex(t, 0.028)))) * ex(t, 0.12)); return drive(o, 1.7); },
  snare: (r) => mix(modes(0.28, [[188, 0.05, 0.8], [331, 0.03, 0.5]]), burst(0.28, r, 'hp', 1500, 0.7, 0.065), 0, 0.8),
  rim: (r) => modes(0.08, [[1750, 0.012, 1], [820, 0.012, 0.6]]),
  hat: (r) => burst(0.09, r, 'hp', 7200, 0.8, 0.018), ohat: (r) => burst(0.3, r, 'hp', 6800, 0.8, 0.09), crash: (r) => burst(1.6, r, 'hp', 4200, 0.6, 0.45), shaker: (r) => burst(0.09, r, 'bp', 6200, 1, 0.022, 0.02),
  taiko: (r) => { const o = mk(1); add(o, 0, 1, (t) => Math.sin(TAU * (60 * t + 1.6 * (1 - ex(t, 0.03)))) * ex(t, 0.22) + 0.3 * Math.sin(TAU * 101 * t) * ex(t, 0.1)); mix(o, burst(0.08, r, 'lp', 1700, 0.7, 0.01), 0, 0.55); return fade(drive(o, 1.4), 0.0006, 0.1); },
  shime: (r) => mix(modes(0.25, [[395, 0.045, 1], [640, 0.03, 0.5]]), burst(0.05, r, 'bp', 2400, 1, 0.008), 0, 0.6),
  fuchi: (r) => modes(0.12, [[910, 0.016, 1], [1980, 0.01, 0.6]]),
  kane: () => modes(0.5, [[1720, 0.09, 0.8], [2890, 0.12, 0.6], [4650, 0.08, 0.4]]), chan: () => modes(0.8, [[1720, 0.22, 0.8], [2890, 0.26, 0.6], [4650, 0.14, 0.4]]),
  hyo: (r) => modes(0.25, [[1880, 0.045, 1], [2750, 0.03, 0.7], [4600, 0.012, 0.3]]),
  clap: (r) => { const o = mk(0.25); for (const a of [0, 0.011, 0.022]) mix(o, burst(0.2, r, 'bp', 1500, 1, a > 0.02 ? 0.05 : 0.006), a, 0.8); return o; },
  ha: kakegoe(330, 290, 0.17, 'a'), yo: kakegoe(230, 420, 0.42, 'o'), sore: (r) => { const o = mk(0.5); mix(o, kakegoe(300, 330, 0.16, 'o')(r)); mix(o, kakegoe(350, 270, 0.24, 'e')(r), 0.18); return o; },
  gong: () => modes(4, [[104, 1.6, 0.8], [209, 1.1, 0.7], [288, 0.8, 0.45], [431, 0.6, 0.3], [640, 0.3, 0.25]]),
};
export function renderNote(inst, midi, sec, r) { const x = INST[inst] ? INST[inst](midi, sec, r) : DRUM[inst] ? DRUM[inst](r) : null; return x ? fade(norm(x, 0.85), 0.0003, 0.005) : null; }
