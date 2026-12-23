// 地形と曲線の共通数学（gen_world.mjs と実行時で共用。DOM/three非依存）
import { hashString } from '../core/rng.js';

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;

/** 決定的な2D勾配ノイズ (-1..1) */
export function makeNoise(seed = 1) {
  const s0 = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  const g = (ix, iz) => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return ((h >>> 0) / 4294967296) * 6.283185307;
  };
  const n2 = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const d = (i, j) => { const a = g(ix + i, iz + j); return Math.cos(a) * (fx - i) + Math.sin(a) * (fz - j); };
    return lerp(lerp(d(0, 0), d(1, 0), u), lerp(d(0, 1), d(1, 1), u), v) * 1.5;
  };
  n2.fbm = (x, z, oct = 4, gain = 0.5, lac = 2.03) => { let a = 1, f = 1, s = 0, t = 0; for (let i = 0; i < oct; i++) { s += a * n2(x * f + i * 17.3, z * f - i * 9.1); t += a; a *= gain; f *= lac; } return s / t; };
  n2.ridge = (x, z, oct = 4) => { let a = 1, f = 1, s = 0, t = 0; for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(n2(x * f + i * 31.7, z * f + i * 5.3)) * 1.7; s += a * v * v; t += a; a *= 0.5; f *= 2.1; } return s / t; };
  return n2;
}

/** 正方格子（world.json の heightmap.size/cell に従う）。Rapier heightfield と同じ三角形分割で補間する。 */
export class HeightGrid {
  constructor(size = 1025, cell = 1, data = null) { this.n = size; this.cell = cell; this.o = -(size - 1) * cell / 2; this.h = data || new Float32Array(size * size); }
  static fromU16(u16, min, max, size = 1025, cell = 1) { const g = new HeightGrid(size, cell), k = (max - min) / 65535; for (let i = 0; i < u16.length; i++) g.h[i] = min + u16[i] * k; return g; }
  at(x, z) {
    const n = this.n, h = this.h; let fx = (x - this.o) / this.cell, fz = (z - this.o) / this.cell;
    fx = clamp(fx, 0, n - 1.0001); fz = clamp(fz, 0, n - 1.0001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    const a = h[k], b = h[k + 1], c = h[k + n], d = h[k + n + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  normal(x, z, out, e = 1) { const hx = this.at(x + e, z) - this.at(x - e, z), hz = this.at(x, z + e) - this.at(x, z - e), l = 1 / Math.hypot(hx, 2 * e, hz); out.x = -hx * l; out.y = 2 * e * l; out.z = -hz * l; return out; }
}

/** 向心Catmull-Rom → 等間隔の点列 */
export function resample(points, step = 2, closed = false) {
  const P = points, n = P.length, raw = [];
  const get = (i) => (closed ? P[(i + n) % n] : i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : i >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]] : P[i]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const t1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) ** 0.5, t2 = t1 + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) ** 0.5, t3 = t2 + Math.hypot(p3[0] - p2[0], p3[1] - p2[1]) ** 0.5;
    const m = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.5));
    for (let k = 0; k < m; k++) {
      const t = t1 + (t2 - t1) * k / m, q = [0, 0];
      for (let c = 0; c < 2; c++) {
        const a1 = (t1 - t) / t1 * p0[c] + t / t1 * p1[c], a2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c], a3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
        const b1 = (t2 - t) / t2 * a1 + t / t2 * a2, b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
        q[c] = (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
      }
      raw.push(q);
    }
  }
  raw.push(closed ? raw[0].slice() : P[n - 1].slice());
  const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const L = cum[cum.length - 1], cnt = Math.max(1, Math.round(L / step)), out = []; let j = 0;
  for (let i = 0; i <= cnt; i++) { const s = L * i / cnt; while (j < cum.length - 2 && cum[j + 1] < s) j++; const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]); out.push([lerp(raw[j][0], raw[j + 1][0], t), lerp(raw[j][1], raw[j + 1][1], t)]); }
  return out;
}

export function nearestOnLine(pts, x, z) {
  let bd = Infinity, bi = 0, bt = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], az = a.length > 2 ? a[2] : a[1], bz = b.length > 2 ? b[2] : b[1], dx = b[0] - a[0], dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
    const t = clamp(((x - a[0]) * dx + (z - az) * dz) / l2, 0, 1), ex = a[0] + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
    if (d < bd) { bd = d; bi = i; bt = t; }
  }
  return { d: Math.sqrt(bd), i: bi, t: bt };
}
export function inPoly(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

/** 地表の種類（data/surface.bin, 1024x1024, 1m, 北西原点） */
export const SURF = { grass: 0, forest: 1, rock: 2, dirt: 3, gravel: 4, asphalt: 5, paddy: 6, field: 7, yard: 8, water: 9, floor: 10, track: 11, ballast: 12, concrete: 13, mud: 14, sand: 15, wetrock: 16, pebble: 17 };
export const SURF_API = ['grass', 'grass', 'rock', 'dirt', 'gravel', 'asphalt', 'paddy', 'field', 'dirt', 'water', 'floor', 'dirt', 'gravel', 'floor', 'dirt', 'dirt', 'rock', 'gravel'];

/** 競馬場トラック中心線: s(0..1) → {x,z,heading}。北回り左回り(反時計回り) */
export function trackPoint(tr, s, lane = 0) {
  const r = tr.r + lane, hs = tr.straight, per = 4 * hs + 2 * Math.PI * tr.r; let d = ((s % 1) + 1) % 1 * per;
  // 観客席側(東)の直線を北へ→北カーブを西へ→西の直線を南へ→南カーブ
  if (d < 2 * hs) return { x: tr.cx + r, z: tr.cz + hs - d, heading: Math.PI };
  d -= 2 * hs; const arc = Math.PI * tr.r;
  if (d < arc) { const a = d / tr.r; return { x: tr.cx + Math.cos(a) * r, z: tr.cz - hs - Math.sin(a) * r, heading: Math.PI + a }; }
  d -= arc; if (d < 2 * hs) return { x: tr.cx - r, z: tr.cz - hs + d, heading: 0 };
  d -= 2 * hs; const a = d / tr.r; return { x: tr.cx - Math.cos(a) * r, z: tr.cz + hs + Math.sin(a) * r, heading: a };
}
