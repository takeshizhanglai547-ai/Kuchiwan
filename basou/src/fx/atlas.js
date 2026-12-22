// 粒子アトラスを手続き生成（4x4マス）。R=明暗/熱, G=未使用(=R), B=R, A=形
import * as THREE from 'three';
export const CELL = { puff: 0, puff2: 1, glow: 2, star: 3, leaf: 4, feather: 5, shard: 6, drop: 7, splinter: 8, flame: 9, flame2: 10, ring: 11, straw: 12, square: 13, clod: 14, flash: 15 };
export function makeAtlas(rng, N = 128) {
  const S = N * 4, D = new Uint8Array(S * S * 4), G = 32, L = []; for (let i = 0; i < 4; i++) { const g = new Float32Array(G * G); for (let j = 0; j < g.length; j++) g[j] = rng.next(); L.push(g); }
  const vn = (l, x, y) => { const g = L[l & 3]; const xi = Math.floor(x), yi = Math.floor(y); let f = x - xi, h = y - yi; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const a = g[((yi & 31) << 5) | (xi & 31)], b = g[((yi & 31) << 5) | ((xi + 1) & 31)], c = g[(((yi + 1) & 31) << 5) | (xi & 31)], d = g[(((yi + 1) & 31) << 5) | ((xi + 1) & 31)]; return (a + (b - a) * f) * (1 - h) + (c + (d - c) * f) * h; };
  const fbm = (x, y, o) => { let s = 0, a = 0.5; for (let i = 0; i < 5; i++) { s += a * vn(i + o, x + i * 7.3 + o * 5, y + i * 3.1); x *= 2.03; y *= 2.03; a *= 0.52; } return s; };
  const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), ss = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const F = [];
  const puff = (o) => (x, y, r) => { const n = fbm(x * 2.4 + 5, y * 2.4 + 5, o), n2 = fbm(x * 2.4 + 5.25, y * 2.4 + 5.3, o); const e = r + (n - 0.5) * 0.85; return [cl(0.62 + (n - n2) * 2.6 + y * 0.22), ss(0.86, 0.12, e) * (0.72 + 0.28 * n)]; };
  F[0] = puff(0); F[1] = puff(2);
  F[2] = (x, y, r) => { const g = Math.pow(cl(1 - r), 2.4); return [1, cl(g * 0.75 + Math.exp(-r * r * 60) * 0.8)]; };
  F[3] = (x, y, r) => { const a = Math.atan2(x, -y), k = Math.PI * 2 / 5, m = Math.abs(((a % k) + k * 1.5) % k - k / 2), e = 0.86 * Math.cos(0.628) / Math.cos(Math.max(0, 0.628 - m)) * (0.48 + 0.52 * (1 - m / (k / 2)) ** 1.0); return [cl(1.05 - r * 0.5 + y * 0.12), ss(e + 0.03, e - 0.03, r)]; };
  F[4] = (x, y) => { const w = 0.42 * Math.sqrt(cl(1 - y * y * 1.25)) * (1 - y * 0.25), v = Math.abs(x) < 0.03 ? 0.7 : 1; return [v * (0.75 + 0.25 * fbm(x * 5 + 9, y * 5, 1)), ss(w, w - 0.05, Math.abs(x)) * ss(0.92, 0.85, Math.abs(y))]; };
  F[5] = (x, y) => { x -= y * y * 0.25; const w = 0.26 * Math.sqrt(cl(1 - y * y * 1.1)); return [Math.abs(x) < 0.025 ? 0.72 : 0.92 + 0.08 * Math.sin(y * 60 + x * 30), ss(w, w - 0.08, Math.abs(x) + 0.04 * vn(1, y * 14 + 9, x * 3 + 4))]; };
  F[6] = (x, y) => { const e = Math.max(y * 0.9 + x * 0.5 - 0.42, -y * 0.8 + x * 0.3 - 0.6, -x * 1.2 - y * 0.35 - 0.36, x - 0.5); return [0.7 + 0.3 * cl(-e * 5), e < 0 ? 0.55 + 0.45 * ss(-0.12, 0, e) : 0]; };
  F[7] = (x, y, r) => { const n = fbm(x * 4 + 2, y * 4 + 3, 3), e = r + (n - 0.5) * 0.9; return [0.75 + 0.5 * (n - 0.4), ss(0.7, 0.35, e) * (0.55 + 0.6 * vn(2, x * 11 + 13, y * 11 + 13))]; };
  F[8] = (x, y) => { const w = 0.13 + 0.05 * vn(0, y * 9 + 4, 2); return [0.72 + 0.28 * vn(1, x * 30 + 15, y * 3 + 3), ss(w, w - 0.03, Math.abs(x)) * ss(0.85, 0.7 - 0.25 * vn(2, x * 24 + 12, 1), Math.abs(y))]; };
  const flame = (o) => (x, y, r) => { const n = fbm(x * 2.2 + 3, y * 1.8 + 7, o), e = r * 0.95 + (n - 0.42) * 1.1; const h = ss(0.85, 0.05, e); return [h, ss(0.8, 0.3, e)]; }; F[9] = flame(1); F[10] = flame(3);
  F[11] = (x, y, r) => [1, ss(0.62, 0.86, r) * ss(0.98, 0.88, r)];
  F[12] = (x, y) => { x -= y * y * 0.12; return [0.8 + 0.2 * vn(0, y * 10 + 6, 3), ss(0.05, 0.02, Math.abs(x)) * ss(0.95, 0.9, Math.abs(y))]; };
  F[13] = (x, y) => [0.95, Math.max(Math.abs(x) * 1.4, Math.abs(y)) < 0.8 ? 1 : 0];
  F[14] = (x, y, r) => { const n = fbm(x * 3 + 8, y * 3 + 8, 2), e = r + (n - 0.5) * 0.7; return [0.5 + n * 0.6 + y * 0.15, ss(0.66, 0.58, e)]; };
  F[15] = (x, y, r) => { const a = Math.atan2(y, x), s = 0.35 + 0.65 * Math.pow(Math.abs(Math.cos(a * 2.5 + 0.6)), 6) * (0.6 + 0.4 * vn(1, a * 3 + 12, 1)); const h = cl(1 - r / s); return [cl(h * 1.6), ss(0, 0.45, h)]; };
  for (let c = 0; c < 16; c++) { const cx = (c % 4) * N, cy = (c >> 2) * N, f = F[c]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, r = Math.hypot(x, y); let [v, a] = f(x, y, r); const ed = Math.max(Math.abs(x), Math.abs(y)); if (ed > 0.94) a *= cl((0.995 - ed) / 0.055); const k = ((cy + j) * S + cx + i) * 4; D[k] = D[k + 1] = D[k + 2] = cl(v) * 255; D[k + 3] = cl(a) * 255; } }
  const t = new THREE.DataTexture(D, S, S, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** 痕（4x1）: 0弾痕 1焦げ 2濡れ 3泥 */
export function makeDecalAtlas(rng, N = 128) {
  const W = N * 4, D = new Uint8Array(W * N * 4), ph = Array.from({ length: 40 }, () => rng.next() * 6.28), cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), ss = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); }; const wob = (a, o, k) => { let s = 0; for (let i = 1; i < 9; i++) s += Math.sin(a * i + ph[i + o]) / (i * 0.7 + 1.2); return s * k; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x); const P = [[24, 23, 22, ss(0.36, 0.2, r) + 0.35 * ss(0.85, 0.3, r + wob(a, 0, 0.14))], [14, 12, 11, ss(1, 0.15, r + wob(a, 8, 0.16)) * 0.92], [38, 32, 26, ss(0.86, 0.74, r + wob(a, 16, 0.16)) * 0.5], [58, 44, 30, ss(0.84, 0.7, r + wob(a, 24, 0.24)) * 0.85]]; for (let c = 0; c < 4; c++) { const k = (j * W + c * N + i) * 4; D[k] = P[c][0]; D[k + 1] = P[c][1]; D[k + 2] = P[c][2]; D[k + 3] = cl(P[c][3]) * 255 * (Math.max(Math.abs(x), Math.abs(y)) > 0.97 ? 0 : 1); } }
  const t = new THREE.DataTexture(D, W, N, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
