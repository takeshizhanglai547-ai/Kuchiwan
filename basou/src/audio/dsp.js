// 音の部品箱。DOMもWebAudioも使わない純関数だけ（nodeでも検査できる）。
import { RandomStream, hashString } from '../core/rng.js';
export const SR = 32000;
export const TAU = Math.PI * 2;
export const rngFor = (key) => new RandomStream(hashString(String(key)));
export const mk = (sec) => new Float32Array(Math.max(1, Math.round(sec * SR)));
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

/** out に fn(t,i) を足す。at,dur は秒 */
export function add(out, at, dur, fn) {
  const a = Math.max(0, Math.round(at * SR)), n = Math.min(out.length - a, Math.round(dur * SR));
  for (let i = 0; i < n; i++) out[a + i] += fn(i / SR, i);
  return out;
}
export function mix(out, src, at = 0, gain = 1) {
  const a = Math.round(at * SR), n = Math.min(src.length, out.length - a);
  for (let i = Math.max(0, -a); i < n; i++) out[a + i] += src[i] * gain;
  return out;
}
export const gain = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= typeof g === 'function' ? g(i / SR) : g; return x; };
export const peak = (x) => { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; };
export const rms = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); };
export const norm = (x, to = 0.9) => { const p = peak(x); return p > 1e-9 ? gain(x, to / p) : x; };
export const drive = (x, k) => { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; };
/** 頭と尻のプチ音を消す */
export function fade(x, a = 0.002, b = 0.01) {
  const na = Math.min(x.length, Math.round(a * SR)), nb = Math.min(x.length, Math.round(b * SR));
  for (let i = 0; i < na; i++) x[i] *= i / na; for (let i = 0; i < nb; i++) x[x.length - 1 - i] *= i / nb; return x;
}
/** 継ぎ目なしループ化（尻を頭へ等パワーで重ねる） */
export function loopify(x, xf = 0.25) {
  const n = Math.round(xf * SR), L = x.length - n, y = x.slice(0, L);
  for (let i = 0; i < n; i++) { const k = i / n; y[i] = x[i] * Math.sqrt(k) + x[L + i] * Math.sqrt(1 - k); }
  return y;
}
/** 双2次フィルタ。f は数値か fn(t) */
export function bq(x, type, f, q = 0.707, dbGain = 0) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2; const dyn = typeof f === 'function';
  const set = (fr) => {
    const w = TAU * Math.min(SR * 0.46, Math.max(12, fr)) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q); let A0;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; A0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; A0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; A0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else { const A = 10 ** (dbGain / 40); b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; A0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    b0 /= A0; b1 /= A0; b2 /= A0; a1 /= A0; a2 /= A0;
  };
  if (!dyn) set(f);
  for (let i = 0; i < x.length; i++) {
    if (dyn && (i & 31) === 0) set(f(i / SR));
    const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
  }
  return x;
}
export function noise(sec, r) { const x = mk(sec); for (let i = 0; i < x.length; i++) x[i] = r.next() * 2 - 1; return x; }
export function brown(sec, r) { const x = mk(sec); let v = 0; for (let i = 0; i < x.length; i++) { v = v * 0.997 + (r.next() * 2 - 1) * 0.07; x[i] = v; } return x; }
/** 減衰雑音 */
export function burst(sec, r, type, f, q, dec, atk = 0.001) {
  const x = bq(noise(sec, r), type, f, q); return gain(x, (t) => (t < atk ? t / atk : Math.exp(-(t - atk) / dec)));
}
/** 打撃モード: [[周波数, 減衰秒, 音量]…] */
export function modes(sec, list, detune = 0, r = null) {
  const x = mk(sec);
  for (const [f0, d, a] of list) { const f = f0 * (r ? 1 + r.sym(detune) : 1), w = TAU * f / SR, k = Math.exp(-1 / (d * SR)); let e = a, p = 0; for (let i = 0; i < x.length; i++) { x[i] += Math.sin(p) * e; p += w; e *= k; if (e < 1e-5) break; } }
  return x;
}
/** 位相を積分する発振器。f は数値か fn(t)、shape: sin|saw|sqr|tri（帯域は後段LPで抑える） */
export function osc(sec, f, shape = 'sin', amp = 1) {
  const x = mk(sec); let p = 0; const ff = typeof f === 'function' ? f : () => f, aa = typeof amp === 'function' ? amp : () => amp;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, fr = ff(t), dp = fr / SR; p += dp; if (p >= 1) p -= 1; let v;
    if (shape === 'sin') v = Math.sin(TAU * p);
    else if (shape === 'saw') { v = 2 * p - 1; v -= blep(p, dp); }
    else if (shape === 'sqr') { v = p < 0.5 ? 1 : -1; v += blep(p, dp) - blep((p + 0.5) % 1, dp); }
    else v = 1 - 4 * Math.abs(p - 0.5);
    x[i] = v * aa(t);
  }
  return x;
}
function blep(p, dp) { if (p < dp) { p /= dp; return p + p - p * p - 1; } if (p > 1 - dp) { p = (p - 1) / dp; return p * p + p + p + 1; } return 0; }
/** 撥弦 (Karplus-Strong)。bright 0..1, dec=減衰秒, sawari=びびり, pos=撥の位置 */
export function pluck(sec, f, r, { bright = 0.6, dec = 1.2, sawari = 0, pos = 0.13, hard = 0.5 } = {}) {
  const x = mk(sec), P = SR / f - 0.5, N = Math.floor(P), fr = P - N, d = new Float32Array(N + 2); let lp = 0;
  for (let i = 0; i < d.length; i++) { const v = r.next() * 2 - 1; lp += (v - lp) * (0.15 + 0.85 * hard); d[i] = lp; }
  const k = Math.max(1, Math.floor(N * pos)); for (let i = d.length - 1; i >= k; i--) d[i] -= d[i - k] * 0.7;
  const fb = Math.exp(-6.9 * (1 / f) / dec), b = 0.5 + 0.5 * bright; let i0 = 0, prev = 0, ap = 0, apx = 0; const c = (1 - fr) / (1 + fr), L = N + 1;
  for (let i = 0; i < x.length; i++) {
    const v = d[i0]; let y = (v * b + prev * (1 - b)) * fb; prev = v;
    if (sawari) y -= sawari * 0.12 * Math.max(0, y - 0.05) * (1 + Math.sin(i * 0.31)); // 棹に触れるびびり
    const o = c * y + apx - c * ap; apx = y; ap = o;
    d[i0] = o; if (++i0 >= L) i0 = 0; x[i] = v;
  }
  return x;
}
/** 簡易残響（Schroeder） */
export function reverb(x, tail = 1.2, wet = 0.25, damp = 0.35) {
  const y = new Float32Array(x.length + Math.round(tail * SR)); y.set(x);
  const w = new Float32Array(y.length), C = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => Math.round(n * SR / 44100 * 1.25));
  for (const n of C) { const d = new Float32Array(n), g = Math.pow(0.001, n / SR / tail); let i = 0, lp = 0; for (let k = 0; k < y.length; k++) { const v = d[i]; lp = v * (1 - damp) + lp * damp; d[i] = y[k] + lp * g; if (++i >= n) i = 0; w[k] += v; } }
  for (const n of [225, 556]) { const d = new Float32Array(n); let i = 0; for (let k = 0; k < w.length; k++) { const v = d[i], z = w[k]; d[i] = z + v * 0.5; w[k] = v - z * 0.5; if (++i >= n) i = 0; } }
  for (let k = 0; k < y.length; k++) y[k] += w[k] * wet * 0.3; return y;
}
/** 声道: 声源 x を3フォルマントで着色 */
export function formant(x, F, q = [9, 11, 13], a = [1, 0.6, 0.28]) {
  const y = new Float32Array(x.length); F.forEach((f, i) => { const c = bq(Float32Array.from(x), 'bp', f, q[i] ?? 12); for (let k = 0; k < y.length; k++) y[k] += c[k] * (a[i] ?? 0.2) * 3; }); return y;
}
export const VOWEL = { a: [800, 1250, 2600], i: [310, 2250, 3100], u: [370, 1250, 2450], e: [510, 1900, 2600], o: [480, 860, 2550], n: [280, 1100, 2200] };
