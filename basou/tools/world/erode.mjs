// 水理浸食: 流量累積つき河川侵食（陰解法）＋安息角、雨滴侵食、補間。すべて決定的。
/** 優先度つき氾濫（窪地を埋めながら低い順に並べる）→ order と受け手 rec を返す */
export class Flow {
  constructor(n) { this.n = n; const m = n * n; this.order = new Int32Array(m); this.rec = new Int32Array(m); this.area = new Float64Array(m); this.seen = new Uint8Array(m); this.hk = new Float32Array(m * 2 + 8); this.hv = new Int32Array(m * 2 + 8); this.hn = 0; this.fill = new Float32Array(m); }
  push(k, v) { let i = this.hn++; const K = this.hk, V = this.hv; while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() { const K = this.hk, V = this.hv, r = V[0], n = --this.hn, k = K[n], v = V[n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; return r; }
  run(h, fixed, cell, rain = null) {
    const { n, order, rec, area, seen, fill } = this, m = n * n, OF = [-n - 1, -n, -n + 1, -1, 1, n - 1, n, n + 1], DL = [1.41421, 1, 1.41421, 1, 1, 1.41421, 1, 1.41421]; seen.fill(0); this.hn = 0; let c = 0;
    for (let k = 0; k < m; k++) { rec[k] = -1; const x = k % n, z = (k / n) | 0, edge = x === 0 || z === 0 || x === n - 1 || z === n - 1; if (fixed[k]) { let b = edge; if (!edge) for (let q = 0; q < 8; q++) if (!fixed[k + OF[q]]) { b = true; break; } seen[k] = 1; if (b) this.push(h[k], k); else order[c++] = k; fill[k] = h[k]; } else if (edge) { seen[k] = 1; fill[k] = h[k]; this.push(h[k], k); } }
    while (this.hn) { const k = this.pop(); order[c++] = k; const x = k % n, z = (k / n) | 0; for (let q = 0; q < 8; q++) { const o = OF[q], a = x + ((o + n * 2 + 1) % n) - 1, b = k + o; if (b < 0 || b >= m || a < 0 || a >= n || (z === 0 && o < -1) || (z === n - 1 && o > 1)) continue; if (seen[b]) continue; seen[b] = 1; rec[b] = k; fill[b] = Math.max(h[b], fill[k] + 1e-4 * cell); this.push(fill[b], b); } }
    this.count = c; const a0 = cell * cell;
    for (let i = 0; i < c; i++) { const k = order[i]; area[k] = a0 * (rain ? rain[k] : 1); if (fixed[k] || rec[k] < 0) continue; let bs = 0, br = rec[k]; const x = k % n; if (x > 0 && x < n - 1) for (let q = 0; q < 8; q++) { const b = k + OF[q]; if (b < 0 || b >= m) continue; const s = (fill[k] - fill[b]) / DL[q]; if (s > bs) { bs = s; br = b; } } rec[k] = br; }
    for (let i = c - 1; i >= 0; i--) { const k = order[i]; if (rec[k] >= 0) area[rec[k]] += area[k]; }
    return this;
  }
}
/** 河川侵食: h を破壊的に更新。U=隆起(m/回), K, m, talus=最大勾配(配列) */
export function streamPower(h, n, cell, { fixed, U, K = 0.4, m = 0.45, iters = 40, talus, diff = 0, flow = new Flow(n), rain = null }) {
  const t = diff ? new Float32Array(n * n) : null;
  for (let it = 0; it < iters; it++) {
    flow.run(h, fixed, cell, rain); const { order, rec, area, count, fill } = flow;
    for (let i = 0; i < count; i++) { const k = order[i], r = rec[k]; if (fixed[k] || r < 0) continue; const d = Math.abs(r - k), L = d === 1 || d === n ? cell : cell * 1.41421, F = K * Math.pow(area[k], m) / L; let v = (Math.max(h[k], Math.min(fill[k], h[k] + 0.6)) + U[k] + F * h[r]) / (1 + F); const top = h[r] + L * talus[k]; if (v > top) v = top + (v - top) * 0.25; h[k] = v; }
    if (diff) { t.set(h); for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) { const k = z * n + x; if (!fixed[k]) h[k] += diff * (t[k - 1] + t[k + 1] + t[k - n] + t[k + n] - 4 * t[k]); } }
  }
  return flow;
}
/** 雨滴侵食（1滴ずつ流す）。w=侵食の強さ(0..1) 配列 */
export function droplets(h, n, rng, count, w, { life = 46, inertia = 0.08, cap = 5, er = 0.32, dep = 0.28, evap = 0.018, grav = 5, minS = 0.008 } = {}) {
  for (let q = 0; q < count; q++) {
    let x = 2 + rng.next() * (n - 5), z = 2 + rng.next() * (n - 5), dx = 0, dz = 0, v = 1, wa = 1, s = 0; if (w[((z | 0) * n + (x | 0))] < 0.05) continue;
    for (let i = 0; i < life; i++) {
      const ix = x | 0, iz = z | 0, u = x - ix, t = z - iz, k = iz * n + ix, a = h[k], b = h[k + 1], c = h[k + n], d = h[k + n + 1], gx = (b - a) * (1 - t) + (d - c) * t, gz = (c - a) * (1 - u) + (d - b) * u, y = a * (1 - u) * (1 - t) + b * u * (1 - t) + c * (1 - u) * t + d * u * t;
      dx = dx * inertia - gx * (1 - inertia); dz = dz * inertia - gz * (1 - inertia); const l = Math.hypot(dx, dz); if (l < 1e-6) break; dx /= l; dz /= l; const nx = x + dx, nz = z + dz; if (nx < 2 || nz < 2 || nx > n - 3 || nz > n - 3) break;
      const jx = nx | 0, jz = nz | 0, p = nx - jx, r = nz - jz, j = jz * n + jx, y2 = h[j] * (1 - p) * (1 - r) + h[j + 1] * p * (1 - r) + h[j + n] * (1 - p) * r + h[j + n + 1] * p * r, dh = y2 - y, C = Math.max(-dh, minS) * v * wa * cap, W = w[k];
      if (s > C || dh > 0) { const m = dh > 0 ? Math.min(dh, s) : (s - C) * dep; s -= m; const g = m * W; h[k] += g * (1 - u) * (1 - t); h[k + 1] += g * u * (1 - t); h[k + n] += g * (1 - u) * t; h[k + n + 1] += g * u * t; }
      else { const m = Math.min((C - s) * er, -dh) * W; s += m; h[k] -= m * 0.30; const f = m * 0.0875; h[k + 1] -= f; h[k - 1] -= f; h[k + n] -= f; h[k - n] -= f; h[k + n + 1] -= f; h[k + n - 1] -= f; h[k - n + 1] -= f; h[k - n - 1] -= f; }
      v = Math.sqrt(Math.max(0.05, v * v - dh * grav * 0.2)); wa *= 1 - evap; x = nx; z = nz; if (wa < 0.05) break;
    }
  }
}
/** 双三次（Catmull-Rom）標本 */
export function bicubic(h, n, fx, fz) {
  fx = Math.min(n - 1.001, Math.max(0, fx)); fz = Math.min(n - 1.001, Math.max(0, fz)); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; let s = 0;
  const w = (t, q) => (q === 0 ? ((-0.5 * t + 1) * t - 0.5) * t : q === 1 ? (1.5 * t - 2.5) * t * t + 1 : q === 2 ? ((-1.5 * t + 2) * t + 0.5) * t : (0.5 * t - 0.5) * t * t);
  for (let b = 0; b < 4; b++) { const jj = Math.min(n - 1, Math.max(0, j + b - 1)) * n; let r = 0; for (let a = 0; a < 4; a++) r += h[jj + Math.min(n - 1, Math.max(0, i + a - 1))] * w(u, a); s += r * w(v, b); } return s;
}
export function bilinear(h, n, fx, fz) { fx = Math.min(n - 1.001, Math.max(0, fx)); fz = Math.min(n - 1.001, Math.max(0, fz)); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v; }
/** 距離変換（近似・8近傍2走査）: d は 0/1e9 で初期化、単位はセル */
export function chamfer(d, n) {
  const a = 1, b = 1.41421; for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const k = z * n + x; let v = d[k]; if (x) v = Math.min(v, d[k - 1] + a); if (z) { v = Math.min(v, d[k - n] + a); if (x) v = Math.min(v, d[k - n - 1] + b); if (x < n - 1) v = Math.min(v, d[k - n + 1] + b); } d[k] = v; }
  for (let z = n - 1; z >= 0; z--) for (let x = n - 1; x >= 0; x--) { const k = z * n + x; let v = d[k]; if (x < n - 1) v = Math.min(v, d[k + 1] + a); if (z < n - 1) { v = Math.min(v, d[k + n] + a); if (x < n - 1) v = Math.min(v, d[k + n + 1] + b); if (x) v = Math.min(v, d[k + n - 1] + b); } d[k] = v; } return d;
}
