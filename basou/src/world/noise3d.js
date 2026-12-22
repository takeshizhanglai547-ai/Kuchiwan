// 雲と水面の素になる周期ノイズ（起動時に生成）
import * as THREE from 'three';
export function cloudNoise(rng, N = 48) {
  const make = (cells) => { const p = new Float32Array(cells ** 3 * 3); for (let i = 0; i < p.length; i++) p[i] = rng.next(); return p; };
  const worley = (p, c) => (x, y, z) => { // 0..1 周期
    x *= c; y *= c; z *= c; const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let m = 9;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = (ix + i + c) % c, b = (iy + j + c) % c, d = (iz + k + c) % c, q = (d * c * c + b * c + a) * 3, dx = ix + i + p[q] - x, dy = iy + j + p[q + 1] - y, dz = iz + k + p[q + 2] - z, r = dx * dx + dy * dy + dz * dz; if (r < m) m = r; } return 1 - Math.min(1, Math.sqrt(m)); };
  const w1 = worley(make(4), 4), w2 = worley(make(9), 9), w3 = worley(make(18), 18); const d = new Uint8Array(N * N * N * 2);
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i += 2) { const X = x / N, Y = y / N, Z = z / N, b = w2(X, Y, Z), c = w3(X, Y, Z); d[i] = 255 * Math.min(1, Math.max(0, w1(X, Y, Z) * 0.62 + b * 0.27 + c * 0.11)); d[i + 1] = 255 * Math.min(1, b * 0.6 + c * 0.4); }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
/** RGBA: R=低周波 G=中 B=細 A=細2 の周期ノイズ 256² */
export function noise2D(rng, N = 256) {
  const layer = (cells, oct) => { const out = new Float32Array(N * N); let amp = 1, tot = 0; for (let o = 0; o < oct; o++) { const c = cells << o, g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = rng.next(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x / N * c, fy = y / N * c, i = fx | 0, j = fy | 0; let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const i1 = (i + 1) % c, j1 = (j + 1) % c; out[y * N + x] += amp * ((g[j * c + i] * (1 - u) + g[j * c + i1] * u) * (1 - v) + (g[j1 * c + i] * (1 - u) + g[j1 * c + i1] * u) * v); } tot += amp; amp *= 0.55; } let mn = 9, mx = 0; for (let i = 0; i < out.length; i++) { out[i] /= tot; mn = Math.min(mn, out[i]); mx = Math.max(mx, out[i]); } for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn); return out; };
  const L = [layer(4, 5), layer(8, 5), layer(24, 3), layer(64, 2)], d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = L[k][i] * 255;
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** 水面の法線（周期波の重ね合わせ） */
export function waterNormals(rng, N = 256) {
  const h = new Float32Array(N * N); for (let k = 0; k < 46; k++) { const f = 2 + Math.floor(rng.next() ** 1.6 * 26), a = rng.next() * 6.283, fx = Math.round(Math.cos(a) * f), fy = Math.round(Math.sin(a) * f), p = rng.next() * 6.283, am = 1 / (Math.hypot(fx, fy) + 1.5); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] += am * Math.sin(6.28318 * (fx * x + fy * y) / N + p); }
  const d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * 3, b = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 3, l = 1 / Math.hypot(a, b, 1), i = (y * N + x) * 4; d[i] = 127.5 - a * l * 127; d[i + 1] = 127.5 - b * l * 127; d[i + 2] = 127.5 + l * 127; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
