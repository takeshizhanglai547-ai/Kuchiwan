// 1m格子の高さ場: 集落の測量 + 侵食した山地 + 田の段差 + 海岸 + 川 + 道路。
import { HeightGrid, makeNoise, smooth, clamp, lerp } from '../../src/world/geom.js';
import { V1, nz, nz2, nzf, nzc, nzr, rs, coastKind, plainW, plainH, flowSpeed } from './base.mjs';
import { bicubic, droplets } from './erode.mjs';
export const N = 1025, SEA = -3;
export function makeLand({ mt, coast, rivers, fields }) {
  const G = new HeightGrid(N, 1), h = G.h, M = N * N, V = new Float32Array(M), RD = new Float32Array(M).fill(1e9), RI = new Int16Array(M).fill(-1), RR = new Int8Array(M).fill(-1), RO = new Float32Array(M), CD = new Float32Array(M), FIX = new Uint8Array(M);
  const stamp = (x0, z0, x1, z1, fn) => { const i0 = clamp(Math.floor(x0 + 512), 0, N - 1), i1 = clamp(Math.ceil(x1 + 512), 0, N - 1), j0 = clamp(Math.floor(z0 + 512), 0, N - 1), j1 = clamp(Math.ceil(z1 + 512), 0, N - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(-512 + i, -512 + j, j * N + i); };
  const area = (o, w, d, blend, fn) => { const r = Math.hypot(w, d) / 2 + blend + 2, s = Math.sin(o.h), c = Math.cos(o.h); stamp(o.x - r, o.z - r, o.x + r, o.z + r, (x, z, k) => { const px = x - o.x, pz = z - o.z, lx = Math.max(0, Math.abs(px * c - pz * s) - w / 2), lz = Math.max(0, Math.abs(px * s + pz * c) - d / 2); if (lx < blend + 1 && lz < blend + 1) fn(k, Math.hypot(lx, lz), x, z); }); };
  // ---- 川からの距離（区間の小数番号つき）
  const idx = new Float32Array(M); rivers.forEach((R, ri) => { const P = R.pts; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], m = a.hw + 30, dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz; stamp(Math.min(a.x, b.x) - m, Math.min(a.z, b.z) - m, Math.max(a.x, b.x) + m, Math.max(a.z, b.z) + m, (x, z, k) => { const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1), px = x - a.x - dx * t, pz = z - a.z - dz * t, d = Math.hypot(px, pz), e = d - lerp(a.hw, b.hw, t); if (e < RD[k] - (RR[k] >= 0 ? P[i].hw * 0 : 0)) { RD[k] = e; RR[k] = ri; idx[k] = i + t; RO[k] = (px * -a.tz + pz * a.tx) < 0 ? -d : d; } }); } }); void RI;
  // ---- 汀線からの距離（内陸が正）
  { const C = []; for (let i = 0; i < coast.inner.length - 1; i++) { const a = coast.inner[i], b = coast.inner[i + 1]; for (let t = 0; t < 4; t++) C.push([lerp(a[0], b[0], t / 4), lerp(a[1], b[1], t / 4)]); } const id = new Int32Array(M).fill(-1), d2 = (k, c) => { const x = k % N - 512 - C[c][0], z = ((k / N) | 0) - 512 - C[c][1]; return x * x + z * z; }; C.forEach((p, c) => { const i = Math.round(p[0] + 512), j = Math.round(p[1] + 512); if (i >= 0 && j >= 0 && i < N && j < N) { const k = j * N + i; if (id[k] < 0 || d2(k, c) < d2(k, id[k])) id[k] = c; } });
    const rel = (k, b) => { const c = id[b]; if (c >= 0 && (id[k] < 0 || d2(k, c) < d2(k, id[k]))) id[k] = c; }; for (let q = 0; q < 2; q++) { for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const k = j * N + i; if (j) { rel(k, k - N); if (i) rel(k, k - N - 1); if (i < N - 1) rel(k, k - N + 1); } if (i) rel(k, k - 1); } for (let i = N - 2; i >= 0; i--) rel(j * N + i, j * N + i + 1); } for (let j = N - 1; j >= 0; j--) { for (let i = N - 1; i >= 0; i--) { const k = j * N + i; if (j < N - 1) { rel(k, k + N); if (i) rel(k, k + N - 1); if (i < N - 1) rel(k, k + N + 1); } if (i < N - 1) rel(k, k + 1); } for (let i = 1; i < N; i++) rel(j * N + i, j * N + i - 1); } }
    for (let k = 0; k < M; k++) { const x = k % N - 512, z = ((k / N) | 0) - 512; CD[k] = Math.sqrt(d2(k, id[k])) * (z < coast.zAt(x) ? 1 : -1); } }
  // ---- 土台
  const yae = rivers[0].pts, H1 = V1.H, landAt = (x, z, k) => { if (RR[k] === 0 && z < 330) { const i = idx[k] | 0, p = yae[i], o = RO[k], a = Math.abs(o); if (a < 18) { const s = o < 0 ? -1 : 1, q = H1.at(p.x - p.tz * s * 18, p.z + p.tx * s * 18), r = H1.at(p.x - p.tz * s * 22, p.z + p.tx * s * 22), v = Math.max(H1.at(x, z), Math.min(q, r) - 0.1); return lerp(v, H1.at(x, z), smooth(14.5, 18, a)); } } return H1.at(x, z); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i - 512, z = j - 512, k = j * N + i, w = bicubic(mt.W, 513, i / 2, j / 2), c = CD[k]; let v = bicubic(mt.h2, 513, i / 2, j / 2); V[k] = clamp(w, 0, 1); const pw = z > 288 ? plainW(x, z, c) : 0;
    if (w > 0.4) { const old = pw > mt.mask.at(x, z) ? plainH(x, z, c) : landAt(x, z, k); v = lerp(v, old, smooth(0.4, 0.88, w)); }
    h[k] = v;
  }
  // 山肌の細かな刻み（岩稜・小崩落）
  const wd = new Float32Array(M); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i, m = clamp(1 - V[k] * 1.5, 0, 1); wd[k] = m * smooth(4, 20, CD[k]); } droplets(h, N, rs('drops1'), 190000, wd, { life: 60, er: 0.25, cap: 0.5 });
  { const t = h.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (wd[k] < 0.05) continue; const x = i - 512, z = j - 512, sl = Math.hypot(t[k + 1] - t[k - 1], t[k + N] - t[k - N]) / 2, rock = smooth(0.78, 1.25, sl), y = t[k]; const crag = nzr.fbm(x / 7 + y / 19, z / 7, 3) * 1.5 + (Math.abs(((y + 2.2 * nzr(x / 23, z / 23)) / 3.4) % 1 - 0.5) - 0.25) * 1.6; h[k] += wd[k] * (rock * crag + (1 - rock) * 0.16 * nz2.fbm(x / 5, z / 5, 2)); } }
  // ---- 田畑の段差（土手・石垣）
  { const best = new Float32Array(M).fill(1e9), val = new Float32Array(M), lo = new Float32Array(M).fill(1e9); for (const f of fields) { const y = f.level - (f.type === 'paddy' ? 0.12 : 0); area(f.o, f.w, f.d, 3, (k, d) => { if (d < best[k]) { best[k] = d; val[k] = y; } if (d < 0.75) lo[k] = Math.min(lo[k], y); }); } for (let k = 0; k < M; k++) if (best[k] < 3) { const y = Math.min(val[k], lo[k]); h[k] = lerp(y, h[k], smooth(0.75, 2.4, best[k])); if (best[k] < 0.8) FIX[k] = 1; } }
  return { G, h, V, RD, RR, RO, idx, CD, FIX, stamp, area, N };
}
/** 敷地の平坦面 */
export function burnPads(L, pads) { const best = new Float32Array(N * N).fill(1e9), val = new Float32Array(N * N), bl = new Float32Array(N * N); for (const p of pads) L.area(p, p.w, p.d, p.blend, (k, d) => { if (d < p.blend && d < best[k]) { best[k] = d; val[k] = p.y; bl[k] = p.blend; } }); for (let k = 0; k < N * N; k++) if (best[k] < 1e8 && !(L.FIX[k] === 1 && best[k] > 0.8)) { L.h[k] = lerp(val[k], L.h[k], smooth(0.7, Math.min(bl[k], 1.2 + 1.5 * Math.abs(val[k] - L.h[k])), best[k])); if (best[k] < 0.8) L.FIX[k] = 2; } }

/** 海岸の断面 */
export function shapeCoast(L, coast) {
  const { h, CD, stamp } = L; const cap = (x, z) => 15 + 5.5 * nzc.fbm(x / 60, z / 60, 2) + 7 * Math.exp(-(((x + 385) / 46) ** 2 + ((z - 432) / 30) ** 2)) + 10 * smooth(-440, -512, x);
  // 岬の台地のうねりと沢筋
  stamp(-512, 285, -170, 512, (x, z, k) => { const w = smooth(6, 50, CD[k]) * smooth(285, 312, z) * smooth(-170, -215, x); if (w > 0) h[k] += w * (6.5 * nzc.fbm(x / 62 + 3, z / 62, 3) + 5.5 * (0.35 - Math.max(0, 1 - Math.abs(nzc.fbm(x / 78 + 9, z / 60 + 4, 2)) * 4.5)) + 0.6 * nzr.fbm(x / 11, z / 11, 2)); });
  stamp(-512, 280, 512, 512, (x, z, k) => {
    const c0 = CD[k]; if (c0 > 96) return; const K = coastKind(x, c0), T0 = h[k], n1 = nzc.fbm(x / 26, z / 26, 3), n2 = nzc.fbm(x / 7.5 + 9, z / 7.5, 2), rk = nzr.fbm(x / 4.6, z / 4.6, 3); let y = 0, W = 0;
    if (K.cliff > 0) { const rib = 1 - Math.abs(nzc.fbm(x / 23 + 3, z / 58, 2)) * 2.6, gul = 1 - Math.abs(nzr.fbm(x / 9.5 + 7, z / 30, 2)) * 2.4, c = c0 + (x > 400 ? 5 : 10) * n1 + 3.2 * n2 + (4.2 * (rib - 0.45) + 1.5 * (gul - 0.5)) * smooth(-6, 6, c0) * smooth(60, 30, c0), top = Math.max(T0, x < -200 ? lerp(T0, cap(x, z), smooth(-250, -300, x)) : 0), b = 2.5 + 7 * smooth(-0.1, 0.5, nzc.fbm(x / 34 + 20, z / 90, 2)); let v;
      if (c < 0) { const d = -c, reef = smooth(0.12, 0.52, nzr.fbm(x / 17 + 5, z / 17, 3)) * smooth(52, 14, d); v = -3.15 - 0.20 * d - 6.5 * (1 - Math.exp(-d / 26)) + 0.7 * rk; v = Math.max(v, lerp(v, -2.2 + 2.6 * rk + 1.2 * n2, reef)); } else if (c < b) v = -3.0 + 0.10 * c + 0.55 * rk + 0.25 * smooth(0, 1.5, c); else { const e = c - b, st = nzc.fbm(x / 31 + 4, z / 31, 2), S = 1.75 + 1.5 * st, yy = -2.6 + 0.1 * b + e * S; const lay = (yy + 1.6 * nzr(x / 31, z / 31) + x * 0.06) / 2.7; v = yy + (smooth(0.25, 0.75, lay - Math.floor(lay)) - (lay - Math.floor(lay))) * 1.9 + 0.8 * rk; v = Math.min(v, lerp(top - 1.6 - 1.4 * n2, top, smooth(5, 26, e))); }
      y += v * K.cliff; W += K.cliff; }
    if (K.beach > 0) { const c = c0 + 2.2 * nzc(x / 34, 3) + 0.7 * nzc(x / 9, 5); let v; if (c < 0) { const d = -c; v = -3 - 0.05 * d - 0.0007 * d * d + 0.55 * Math.exp(-(((d - 34) / 9) ** 2)) * (0.6 + nzc(x / 40, 9)) + 0.05 * nzc(x / 5, z / 3); } else { const berm = 16 + 2 * nzc(x / 50, 2), cusp = 0.10 * Math.sin(x / 4.1 + 2 * nzc(x / 30, 1)) * Math.exp(-(((c - 9) / 6) ** 2)); v = c < berm ? -3 + 0.088 * c + cusp : -3 + 0.088 * berm + 0.42 * smooth(berm, berm + 3, c) + 0.016 * (c - berm); v += (1.35 + 0.6 * nzc(x / 21, z / 21)) * Math.exp(-(((c - 42) / 8) ** 2)) + 0.05 * nz2(x / 2.4, z / 2.4) * smooth(12, 22, c); } v = lerp(v, T0, smooth(46, 66, c)); y += v * K.beach; W += K.beach; }
    if (K.harbor > 0) { const c = c0; let v; if (c < 0) v = -3 - 4.6 * smooth(-0.2, 1.6, -c) - 0.055 * -c; else v = lerp(-1.05, T0, smooth(20, 27, c)); if (Math.abs(x - 81.5) < 4.5 && c < 11) { const sl = -1.05 - (11 - c) * 0.17; v = lerp(c < 0 ? Math.max(v, sl) : Math.min(v, sl), v, smooth(3.3, 4.5, Math.abs(x - 81.5))); } y += v * K.harbor; W += K.harbor; }
    if (K.rocky > 0) { const c = c0 + 5 * n1 + 2.6 * n2; let v; if (c < 0) { const d = -c, reef = smooth(0.18, 0.55, nzr.fbm(x / 13 + 5, z / 13, 3)) * smooth(34, 8, d); v = -3.05 - 0.085 * d - 0.0006 * d * d + 0.35 * rk; v = Math.max(v, lerp(v, -2.4 + 2 * rk, reef)); } else { v = -3 + 0.115 * Math.min(c, 13) + 0.35 * rk * smooth(-0.1, 0.4, n1 + 0.2) + 0.1 * rk; if (c > 13) v += (c - 13) * (0.85 + 0.5 * n2); v = Math.min(v, lerp(T0, Math.max(T0, -0.4), 1)); } y += v * K.rocky; W += K.rocky; }
    h[k] = W > 0 ? y / W : h[k];
  });
}
/** 川を彫る。戻り値: 水面の下か(1)・川原(2)・岸(3) の図 */
/** 渓流の水面を実際の谷底に合わせる（計画の縦断が地面より高い所は谷底まで下げ、下流へ単調に。合流点・平野の水位より下へは行かない） */
export function settleRivers(L, rivers) {
  for (const R of rivers) { const P = R.pts, n = P.length, big = R.id === 'yae', end = big ? P.findIndex((p) => p.z > -250) : n - 1, floor = P[end].y, lip = R.falls.find((f) => f.k === 'fall')?.i ?? -99; let prev = 1e9, moved = 0;
    for (let i = 0; i <= end; i++) { const p = P[i]; let T = 1e9; for (let o = -p.w - 0.6; o <= p.w + 0.6; o += 0.6) T = Math.min(T, L.G.at(p.x - p.tz * (p.off + o), p.z + p.tx * (p.off + o))); let y = p.y; if (i < lip - 14 || i > lip + 6) y = Math.min(y, T - (big ? 0.5 : 0.28)); y = Math.max(Math.min(y, prev - 0.0004), floor + (end - i) * 0.0004); if (p.y - y > 0.3) moved++; p.y = y; prev = y; }
    if (moved) { flowSpeed(P); console.log(`  ${R.id}: 谷底に合わせた点 ${moved}`); } R.falls = R.falls.filter((f) => f.k !== 'step' || P[Math.max(0, f.i - 3)].y - P[Math.min(n - 1, f.i + 3)].y > 0.45); }
}
/** 道・線路・敷地の造成の後で、橋の下や合流点に残った土を低水路の形に掘り直す。急な岸は橋台・護岸が受ける */
export function reopenRivers(L, rivers) {
  const { h, CD } = L; let n = 0; for (const R of rivers) for (let i = 0; i < R.pts.length - 1; i++) { const a = R.pts[i], b = R.pts[i + 1], A = [a.x - a.tz * a.off, a.z + a.tx * a.off], B = [b.x - b.tz * b.off, b.z + b.tx * b.off], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz || 1e-6, m = Math.max(a.w, b.w) + 2.4;
    L.stamp(Math.min(A[0], B[0]) - m, Math.min(A[1], B[1]) - m, Math.max(A[0], B[0]) + m, Math.max(A[1], B[1]) + m, (x, z, k) => { if (CD[k] < -2 || (R.pool && Math.hypot(x - R.pool.x, z - R.pool.z) < R.pool.r - 2.4)) return; const t = ((x - A[0]) * dx + (z - A[1]) * dz) / l2; if (t < -0.02 || t > 1.02) return; const w = lerp(a.w, b.w, t), f = Math.abs((x - A[0]) * -dz + (z - A[1]) * dx) / Math.sqrt(l2) - w; if (f > 2.4) return; const y = lerp(a.y, b.y, t), u = clamp(1 + f / w, 0, 1), v = f < 0 ? y - lerp(a.dep, b.dep, t) * Math.pow(1 - u * u, 0.6) : y + 0.04 + f * 2.6; if (h[k] > v + 0.02) { h[k] = v; n++; } }); } return n;
}
/** 川を削る。戻り値 1=水面下 2=礫の川原 3=岸 */
export function carveRivers(L, rivers) {
  const { h, RD, RR, RO, idx, CD } = L, RV = new Uint8Array(N * N);
  for (let k = 0; k < N * N; k++) {
    if (RR[k] < 0 || RD[k] > 28) continue; const R = rivers[RR[k]], big = RR[k] === 0, i = Math.min(R.pts.length - 2, idx[k] | 0), t = idx[k] - i, a = R.pts[i], b = R.pts[i + 1], x = k % N - 512, z = ((k / N) | 0) - 512; if (CD[k] < -2) continue; if (R.pool && Math.hypot(x - R.pool.x, z - R.pool.z) < R.pool.r) { RV[k] = Math.hypot(x - R.pool.x, z - R.pool.z) < R.pool.r - 1.6 ? 1 : 3; continue; }
    const y = lerp(a.y, b.y, t), hw = lerp(a.hw, b.hw, t), dep = lerp(a.dep, b.dep, t), rk = lerp(a.rk, b.rk, t), s = lerp(a.s, b.s, t), off = lerp(a.off, b.off, t), w = lerp(a.w, b.w, t), bf = lerp(a.bf, b.bf, t), aa = lerp(a.a, b.a, t), o = RO[k], T = h[k], sd = o < off ? -1 : 1;
    const n = nz2.fbm(x / 6, z / 6, 2), nn = nzr.fbm(x / 2.7, z / 2.7, 2), B = bf * (1 + 0.20 * nzc.fbm(s / 15 + sd * 31, RR[k] * 9, 2)) + n * Math.min(0.9, bf * 0.12), edge = sd > 0 ? B - off : B + off, wb = Math.max(0, edge - w), f = Math.abs(o - off) - w + n * Math.min(1.2, w * 0.17), cut = smooth(1.6, 0.3, wb); let v;
    if (f < 0) { const c = off + 0.32 * aa * w, u = clamp((o - c) / (o > c ? off + w - c : c - off + w), -1, 1); let d = dep * Math.pow(1 - u * u, 0.7); if (big && a.lo > 0.3) { const bar = smooth(0.30, 0.62, nzc.fbm(s / 38, o / 7 + 3, 2) + 0.12) * smooth(420, 520, s); d = lerp(d, -0.22, bar * 0.9 * smooth(0, 3, -f)); } d += nn * lerp(0.08, 0.42, rk) * Math.min(1, hw / 3); v = y - Math.max(d, -0.55); RV[k] = v < y ? 1 : 2; }
    else if (f < wb) { const g = f / wb, hb = 0.05 + Math.min(0.60, f * lerp(0.075, 0.14, rk)) + 0.17 * nzc.fbm(s / 10, o / 3.1 + 5, 2) * smooth(0.5, 2.5, f) - 0.24 * Math.exp(-(((g - 0.84) / 0.10) ** 2)) * smooth(2, 5, wb) + nn * lerp(0.05, 0.38, rk); v = y + Math.max(0.03, hb); if (v < T + 0.25) RV[k] = 2; if (T < v && CD[k] > 8) { h[k] = v; RV[k] = 2; } }
    else { const g = f - wb, hiS = lerp(0.70, 1.5, rk) * (1 + 1.1 * cut) * (0.85 + 0.6 * smooth(-0.3, 0.4, n)); v = y + 0.05 + Math.min(0.55, wb * 0.075) + g * hiS + nn * lerp(0.05, 0.3, rk) + n * 0.12; if (g < 0.4 && v < T + 0.1) RV[k] = 2; else if (v < T) RV[k] = 3;
      const crest = y + (big ? 0.95 : 0.42), wl = big ? smooth(1.2, 3.2, g) * smooth(11, 6, g) : smooth(0.4, 1.1, g) * smooth(4.5, 2, g); if (T < crest && L.V[k] < 2) { const up = lerp(T, crest, wl); h[k] = Math.min(up, Math.max(v, T)); if (up > T + 0.05 && L.FIX[k] === 1) L.FIX[k] = 0; continue; } }
    if (v < T) h[k] = v;
  }
  return RV;
}
/** 帯状の造成。list: {pts:[[x,z,y]], hw, skip, cut, max} — 盛土・切土は安息角で擦りつける */
export function burnLines(L, list, { slope = 1.1, shoulder = 0 } = {}) {
  const best = new Float32Array(N * N).fill(1e9), val = new Float32Array(N * N), W = new Float32Array(N * N), wd = new Float32Array(N * N), wl = new Uint8Array(N * N); for (const l of list) for (let i = 0; i < l.pts.length - 1; i++) { if (l.skip?.[i]) continue; const a = l.pts[i], b = l.pts[i + 1], m = l.hw + (l.reach ?? 18), dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-6; L.stamp(Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, (x, z, k) => { const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), d = Math.max(0, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) - l.hw), y = lerp(a[2], b[2], t) + (a[3] || b[3] ? lerp(a[3] || 0, b[3] || 0, t) * clamp(((x - a[0] - dx * t) * -dz + (z - a[1] - dz * t) * dx) / Math.sqrt(l2), -l.hw, l.hw) : 0); if (d < 2.5) { const w = 1 / (0.05 + d) ** 2; W[k] += w; wd[k] += w * y; } if (d < best[k]) { best[k] = d; val[k] = y; wl[k] = l.wall ? 1 : 0; } }); }
  for (let k = 0; k < N * N; k++) { const d = best[k]; if (d > 1e8) continue; const y = W[k] > 0 && d < 2.5 ? lerp(wd[k] / W[k], val[k], smooth(1.2, 2.5, d)) : val[k], T = L.h[k], fx = L.FIX[k] ? 1 : 0; if (d < 0.35 + shoulder) { L.h[k] = y; if (!fx) L.FIX[k] = 3; continue; } if (fx) { if (d < 1.4) L.h[k] = lerp(y, T, smooth(0.35, 1.4, d)); continue; } const g = (d - 0.35 - shoulder) * slope, a = wl[k] ? 2.7 * smooth(0.5, 1.7, d) : 0, bb = wl[k] ? 1.9 * smooth(0.5, 1.7, d) : 0; L.h[k] = T > y ? Math.min(T, y + a + g * (1 + 0.12 * nz2(k % N / 7, k / N / 7))) : Math.max(T, y - bb - g * 0.7); }
}
void nz; void nzf; void makeNoise;
