// 八重咲村の地形: 山地の侵食・海岸・川・道路の縦断。高さ場(1m)と水系を返す
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { RandomStream, hashString } from '../../src/core/rng.js';
import { makeNoise, HeightGrid, resample, smooth, clamp, lerp } from '../../src/world/geom.js';
import { streamPower, droplets, bicubic, chamfer, Flow } from './erode.mjs';
const DIR = path.dirname(fileURLToPath(import.meta.url)), gz = (f) => zlib.gunzipSync(fs.readFileSync(path.join(DIR, f)));
export const rs = (n) => new RandomStream(hashString('basou:' + n));
/** 第1期で確定した集落の測量図（建物・田畑・道路・住民の立ち位置と、その地面の高さ） */
export const V1 = JSON.parse(gz('village_v1.json.gz')); export const SF1 = new Uint8Array(gz('surface_v1.bin.gz'));
{ const b = gz('height_v1.bin.gz'); V1.H = HeightGrid.fromU16(new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), V1.heightmap.min, V1.heightmap.max, 513, 2); }
// ウメの庭の菜園（ねぎとキャベツ）
for (const [crop, z0, z1] of [['negi', 53.7, 57.0], ['cabbage', 49.4, 52.7]]) V1.fields.push({ type: 'field', grow: 1, crop, poly: [[-52.4, z1], [-52.4, z0], [-44.6, z0], [-44.6, z1]], level: 1.95, angle: 1.5708 });
/** 四つ角の小さな広場 */
export const PLAZA = { x0: 29.6, z0: -36.2, x1: 39.6, z1: -27.4 };
export const nz = makeNoise('height'), nz2 = makeNoise('detail'), nzf = makeNoise('forest'), nzc = makeNoise('coast'), nzr = makeNoise('rock');
export const near2 = (pts, x, z) => { let bd = 1e18, bi = 0, bt = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-9, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), ex = a[0] + dx * t - x, ez = a[1] + dz * t - z, d = ex * ex + ez * ez; if (d < bd) { bd = d; bi = i; bt = t; } } return { d: Math.sqrt(bd), i: bi, t: bt }; };
export function basin(x, z) { const bump = 120 * Math.exp(-(((x - 285) / 120) ** 2 + ((z - 150) / 125) ** 2)) + 60 * Math.exp(-(((x + 62) / 70) ** 2 + ((z + 335) / 50) ** 2)); return Math.hypot(x, z * 1.02) - bump + nz.fbm(x / 130, z / 130, 3) * 46; }

// ---- 海岸線（世界の外まで続く入り江と岬）
export function makeCoast(pois) {
  const C = pois.sea.coast, W = [[-3400, 980], [-2700, 700], [-2300, 860], [-1800, 610], [-1450, 700], [-1150, 500], [-930, 590], [-760, 440], [-640, 520]], E = [[620, 500], [740, 440], [900, 600], [1120, 540], [1350, 690], [1750, 600], [2200, 860], [2700, 760], [3400, 1050]];
  const full = resample([...W, ...C, ...E], 8), inner = resample(C, 2), xs = full.map((p) => p[0]); void xs;
  const zAt = (x) => { let lo = 0, hi = full.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (full[m][0] <= x) lo = m; else hi = m; } const a = full[lo], b = full[hi]; return lerp(a[1], b[1], clamp((x - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1)); };
  return { full, inner, zAt };
}
/** 海岸の性格（x で連続に変わる重み） */
/** 海岸の種類の重み。漁港(x 70.5〜161.5)は陸上では護岸で縁を切り、海底では緩やかに移す */
export const HX = [70.5, 161.5];
export const coastKind = (x, c = 1) => { const cliff = Math.max(smooth(-232, -296, x), 0.72 * smooth(436, 486, x)), harbor = c < 0 ? smooth(67, 79, x) * smooth(171, 159, x) : x > HX[0] && x < HX[1] ? 1 : 0, beach = x < 116 ? smooth(-186, -150, x) * (1 - harbor) : 0; return { cliff, beach, harbor, rocky: Math.max(0, 1 - cliff - beach - harbor) }; };

// ---- 川の縦断
const LEVEL = { yae: [13.6, 10.4, 7.6, 4.3, 1.7, -0.95, -1.14, -1.2, -1.95, -2.03, -2.1, -2.18, -2.28, -2.38, -2.48, -2.6, -2.8, -3.0], higashi: null, taki: [35, 27.5, 13.22, 9.0, 3.4, -0.96], hora: [20, 8.4, 1.15, 0.35, -0.8, -2.02] };
const DEPTH = { yae: [0.7, 0.8, 0.8, 0.9, 1, 1.1, 1.2, 1.5, 1.2, 1.4, 1.4, 1.5, 1.6, 1.7, 1.8, 1.7, 1.6, 1.4], higashi: [0.3, 0.35, 0.4, 0.45, 0.5, 0.6, 0.7, 0.8, 0.9, 0.9, 0.8], taki: [0.25, 0.3, 1.5, 0.4, 0.45, 0.6], hora: [0.2, 0.25, 0.3, 0.3, 0.35, 0.45] };
const ROCKY = { yae: (z) => smooth(-255, -315, z), higashi: (z) => Math.max(0.25, smooth(120, -40, z)), taki: () => 1, hora: (z, x) => smooth(-255, -310, x) };
/** 流速: 勾配と瀬・淵から */
export function flowSpeed(pts) { const n = pts.length; pts.forEach((p, i) => { const sl = (pts[Math.max(0, i - 4)].y - pts[Math.min(n - 1, i + 4)].y) / (2 * 8); p.v = clamp(0.35 + 5.2 * Math.sqrt(Math.max(0, sl)) * (0.8 + 0.5 * (1 - p.q)), 0.3, 3.4); }); }
/** 低水路。河道(半幅bf)の中を、淵(狭く深い)と瀬(広く浅い)を交互に繰り返しながら左右へ振れ、反対側に礫の砂州を残す。橋・堰では中央へ寄せ、釣り場では岸へ寄せる */
const CHAN = { yae: { add: 1.6, lam: 10.5 }, higashi: { add: 0.8, lam: 12 } };
function channel(id, pts, line, { cross = [], lure = [] }) {
  const c = CHAN[id], n = pts.length; if (!c) { pts.forEach((p, i) => { p.off = 0; p.w = p.bf = p.hw; p.a = 0; p.q = 0.5 + 0.5 * Math.sin(i / 9.5); p.dep = Math.max(0.16, p.d0 * (0.72 + 0.5 * Math.abs(p.b) + 0.22 * Math.sin(i / 9.5 + 2 * nzr(i / 30, 4)))); }); return; }
  let phi = 1.2; let a = pts.map((p, i) => { p.lo = smooth(225, 300, p.z); p.bf = p.hw + c.add; phi += 6.2832 * 2 / (c.lam * p.bf * (1 + 0.30 * nzr.fbm(i / 45, id.length, 2))); const s = Math.sin(phi) + 0.22 * Math.sin(phi * 2.3 + 1); return clamp(-1.7 * p.b + 1.15 * s * (1 - 0.55 * Math.abs(p.b)), -1, 1); });
  for (const q of lure) { let b = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd) { bd = d; b = i; } }); if (bd > 24) continue; const p = pts[b], sg = (q.x - p.x) * -p.tz + (q.z - p.z) * p.tx < 0 ? -1 : 1; for (let i = Math.max(0, b - 16); i <= Math.min(n - 1, b + 16); i++) a[i] = lerp(a[i], sg * 0.95, smooth(16, 6, Math.abs(i - b))); }
  a = a.map((v, i) => { const p = pts[i]; let d = 1e9; for (const q of cross) d = Math.min(d, Math.hypot(q[0] - p.x, q[1] - p.z)); return v * (0.2 + 0.8 * smooth(12, 34, d)); });
  for (let q = 0; q < 5; q++) a = a.map((v, i) => (a[Math.max(0, i - 2)] + 2 * v + a[Math.min(n - 1, i + 2)]) / 4);
  pts.forEach((p, i) => { const q = p.q = Math.abs(a[i]), wf = lerp(lerp(lerp(0.78, 0.45, q ** 1.3), lerp(0.84, 0.58, q), p.rk), lerp(0.94, 0.72, q), p.lo); p.a = a[i]; p.w = Math.max(0.9, p.bf * wf * (1 + 0.12 * nzr.fbm(i / 7 + 40, id.length, 2))); p.off = a[i] * (p.bf - p.w) * 0.98; p.dep = Math.max(0.18, p.d0 * lerp(0.36 + 1.25 * q ** 1.4, 0.82 + 0.35 * q, p.lo)); });
  // 水面の勾配は瀬に集め、淵は平らに
  const top = [0]; for (let i = 2; i < n - 2; i++) if (p2(i) > 0.5 && p2(i) >= p2(i - 1) && p2(i) > p2(i + 1) && i - top[top.length - 1] > 6) top.push(i); top.push(n - 1); function p2(i) { return pts[i].q; }
  const Y = pts.map((p) => p.y); for (let k = 0; k < top.length - 1; k++) { const i0 = top[k], i1 = top[k + 1]; let W = 0; const cw = [0]; for (let i = i0 + 1; i <= i1; i++) { W += 0.10 + 1.7 * (1 - pts[i].q) ** 1.6; cw.push(W); } for (let i = i0; i <= i1; i++) { const y = Y[i0] - (Y[i0] - Y[i1]) * cw[i - i0] / W; pts[i].y = lerp(y, Y[i], smooth(0.30, 0.62, pts[i].rk)); } }
  for (let i = 1; i < n; i++) if (pts[i].y > pts[i - 1].y - 0.0004) pts[i].y = pts[i - 1].y - 0.0004;
}
export function makeRivers(pois, opt = {}) {
  return pois.rivers.map((r) => {
    const P = r.points, line = resample(P.map((p) => [p[0], p[1]]), 2), S = [0]; for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const key = P.map((p) => { let b = 0, bd = 1e9; line.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; b = i; } }); return b; }); key[0] = 0; key[key.length - 1] = line.length - 1;
    const lv = LEVEL[r.id] || P.map((p) => p[2]), prof = (A, i) => { let k = 0; while (k < key.length - 2 && key[k + 1] <= i) k++; return lerp(A[k], A[k + 1], clamp((i - key[k]) / Math.max(1, key[k + 1] - key[k]), 0, 1)); };
    const y = line.map((_, i) => prof(lv, i)), rk = line.map((p) => clamp(ROCKY[r.id](p[1], p[0]), 0, 1)), falls = [], rng = rs('river:' + r.id), n = line.length;
    // 岩の急流は小さな落ち込みの連なりにする
    const drop = new Float32Array(n); for (let i = 6; i < n - 8;) { const gap = 6 + rng.int(0, 5), j = Math.min(n - 1, i + gap), d = y[i] - y[j]; if (rk[i] > 0.55 && d > 0.42) drop[i + (gap >> 1)] = d * rng.range(0.45, 0.62); i = j; }
    const yy = y.slice(); { let i = 0; while (i < n) { let j = i; if (drop[i] > 0) { const a = i; const span = 5; const top = y[Math.max(0, a - span)], bot = y[Math.min(n - 1, a + span)], d = Math.min(drop[i], top - bot); for (let k = Math.max(0, a - span); k <= Math.min(n - 1, a + span); k++) { const up = k < a, t = up ? (k - a + span) / span : (k - a) / span; yy[k] = up ? lerp(top, (top + bot) / 2 + d / 2, t) : lerp((top + bot) / 2 - d / 2, bot, t); } falls.push({ i: a, k: 'step' }); } i = j + 1; } }
    for (let i = 1; i < n; i++) if (yy[i] > yy[i - 1] - 0.0004) yy[i] = yy[i - 1] - 0.0004;
    const tan = line.map((_, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
    let bend = line.map((_, i) => { const a = tan[Math.max(0, i - 7)], b = tan[Math.min(n - 1, i + 7)]; return (a[0] * b[1] - a[1] * b[0]) / 28; }); for (let q = 0; q < 4; q++) bend = bend.map((v, i) => (bend[Math.max(0, i - 2)] + 2 * v + bend[Math.min(n - 1, i + 2)]) / 4);
    const w0 = P.map((p) => p[3] ?? 2), pts = line.map((p, i) => { const w = prof(w0, i) * (1 + 0.16 * nzr.fbm(i / 17 + 3, r.id.length * 7.3, 2)), hw = Math.max(0.7, w / 2), b = clamp(bend[i] * hw * (r.id === 'yae' ? 9 : 7), -1, 1); return { x: p[0], z: p[1], y: yy[i], hw, d0: prof(DEPTH[r.id], i), b, rk: rk[i], tx: tan[i][0], tz: tan[i][1], s: S[i] }; });
    channel(r.id, pts, line, opt);
    flowSpeed(pts);
    return { id: r.id, name: r.name, pts, falls };
  });
}
/** 川に設備を足す: 取水堰と大滝 */
export function setFall(R, x, z, top, bottom, kind, width) { let b = 0, bd = 1e9; R.pts.forEach((p, i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = i; } }); for (let i = 0; i < R.pts.length; i++) { if (i < b && R.pts[i].y < top) R.pts[i].y = top + (b - i) * 0.0006; if (i >= b && R.pts[i].y > bottom) R.pts[i].y = bottom - (i - b) * 0.0006; } for (let i = b - 1; i >= 0 && R.pts[i].y > top && kind === 'weir'; i--) if (R.pts[i].y < top + 0.02) R.pts[i].y = top + (b - i) * 0.0006; for (let i = 1; i < R.pts.length; i++) if (R.pts[i].y > R.pts[i - 1].y - 0.0004) R.pts[i].y = R.pts[i - 1].y - 0.0004; R.falls = R.falls.filter((f) => Math.abs(f.i - b) > 7); R.falls.push({ i: b, k: kind, width }); return b; }

// ---- 山地
export function makeMountains({ pois, coast, rivers, roads, rail, lock, log }) {
  const N = 513, CM = 10, oM = -(N - 1) * CM / 2, m = new Float32Array(N * N), fix = new Uint8Array(N * N), U = new Float32Array(N * N), tl = new Float32Array(N * N), rM = rs('macro');
  const yaeN = [[-120, -512, 14.6], [-96, -600, 20], [-130, -700, 30], [-70, -830, 48], [-120, -980, 72], [-40, -1160, 110]], hig = rivers.find((r) => r.id === 'higashi').pts;
  // 集落の重み（1=測量どおり）
  const mask = villageMask(lock, roads, rail);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = oM + i * CM, z = oM + j * CM, k = j * N + i, cz = coast.zAt(x), c = cz - z, D = Math.max(Math.abs(x), Math.abs(z)); let h = null; const inW = D <= 512;
    if (c < 6) h = -3.4; else if (inW) { const w = mask.at(x, z); if (w > 0.5) h = V1.H.at(x, z); else if (z > 292) { const p = plainW(x, z, c); if (p > 0.5) h = plainH(x, z, c); } }
    if (h == null && z < -470 && x > -260 && x < 100) { const q = near2(yaeN, x, z); if (q.d < 9) h = lerp(yaeN[q.i][2], yaeN[q.i + 1][2], q.t); }
    if (h == null && inW && x > 370) { let b = 1e9, bi = 0; for (let q = 0; q < hig.length; q += 3) { const d = Math.hypot(hig[q].x - x, hig[q].z - z); if (d < b) { b = d; bi = q; } } if (b < 8) h = hig[bi].y; }
    if (h != null) { fix[k] = 1; m[k] = h; } else m[k] = 6 + 5 * nz.fbm(x / 210, z / 210, 3) + rM.next() * 1.2;
    const far = smooth(500, 2300, Math.hypot(x, z)), capew = smooth(-150, -230, x) * smooth(285, 335, z) * smooth(-700, -520, x), ew = smooth(200, 240, x) * smooth(285, 300, z), ridge = nz.fbm(x / 620 + 9, z / 620, 3);
    U[k] = (3.5 + 3.6 * far + 2.4 * clamp(ridge + 0.1, -0.6, 1)) * (1 - 0.80 * capew) * (1 - 0.74 * ew) * smooth(0, 160, c); tl[k] = 0.70 + 0.18 * nz.fbm(x / 150, z / 150 + 7, 2) + 0.10 * far;
  }
  const flow = new Flow(N); streamPower(m, N, CM, { fixed: fix, U, K: 0.36, m: 0.44, iters: 46, talus: tl, diff: 0.018, flow }); log?.('macro');
  // 2m: 支谷・支尾根・崩落斜面
  const n2 = 513, h2 = new Float32Array(n2 * n2), f2 = new Uint8Array(n2 * n2), U2 = new Float32Array(n2 * n2), t2 = new Float32Array(n2 * n2), w2 = new Float32Array(n2 * n2), W1 = new Float32Array(n2 * n2);
  for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) {
    const x = -512 + i * 2, z = -512 + j * 2, k = j * n2 + i, c = coast.zAt(x) - z, w = Math.max(mask.at(x, z), z > 288 ? plainW(x, z, c) : 0); W1[k] = w; const base = bicubic(m, N, (x - oM) / CM, (z - oM) / CM), old = mask.at(x, z) >= (z > 288 ? plainW(x, z, c) : 0) ? V1.H.at(x, z) : plainH(x, z, c);
    const rough = 2.6 * nz.fbm(x / 46, z / 46, 3) + 0.7 * nz2.fbm(x / 11, z / 11, 2); h2[k] = lerp(base + rough * smooth(0.6, 0, w), old, smooth(0, 1, w)); if (w > 0.62 || c < 2) f2[k] = 1; U2[k] = (0.52 + 0.34 * smooth(330, 520, Math.hypot(x, z))) * (1 - w) * (1 - 0.8 * smooth(-150, -230, x) * smooth(285, 335, z)) * (1 - 0.72 * smooth(200, 240, x) * smooth(285, 300, z)); t2[k] = 0.72 + 0.34 * nz.fbm(x / 60 + 40, z / 60, 2); w2[k] = clamp((1 - w) * 1.3, 0, 1) * smooth(2, 26, c);
  }
  const fl2 = new Flow(n2); streamPower(h2, n2, 2, { fixed: f2, U: U2, K: 0.10, m: 0.46, iters: 22, talus: t2, diff: 0.02, flow: fl2 }); log?.('mid'); droplets(h2, n2, rs('drops'), 90000, w2, { cap: 0.32, er: 0.22 }); log?.('drops');
  return { macro: m, N, CM, oM, h2, n2, W: W1, mask, area: fl2.area, fl2 };
}
/** 海辺の平野: 汀線からの距離で決まるゆるい坂 */
export const plainW = (x, z, c) => { if (z < 288) return 0; const e = smooth(208, 236, x + 14 * nz(z / 30, 3)), w = smooth(-196, -158, x + 10 * nz(z / 26, 8)); return smooth(292, 312, z) * w * (1 - e) * smooth(-4, 4, c); };
export const plainH = (x, z, c) => 0.35 + 2.1 * smooth(30, 78, c) + 0.5 * nz.fbm(x / 60, z / 60, 2) + 0.35 * smooth(60, 100, c);

/** 集落の地面をどこまで測量どおり残すか（距離場） */
function villageMask(lock, roads, rail) {
  const n = 512, d = new Float32Array(n * n).fill(1e9), set = (x, z, r) => { for (let j = Math.floor((z - r + 512) / 2); j <= (z + r + 512) / 2; j++) for (let i = Math.floor((x - r + 512) / 2); i <= (x + r + 512) / 2; i++) if (i >= 0 && j >= 0 && i < n && j < n) d[j * n + i] = 0; };
  const rect = (x, z, h, w, l) => { const s = Math.sin(h), c = Math.cos(h); for (let a = -w / 2; a <= w / 2; a += 2) for (let b = -l / 2; b <= l / 2; b += 2) set(x + a * c + b * s, z - a * s + b * c, 1.2); };
  for (const p of V1.plots) rect(p.x + Math.sin(p.heading) * (p.front - p.back) / 2, p.z + Math.cos(p.heading) * (p.front - p.back) / 2, p.heading, p.w + p.side * 2, p.d + p.front + p.back);
  for (const f of V1.fields) { const a = f.poly[0], b = f.poly[1], c = f.poly[2]; if (Math.max(a[1], c[1]) > 342) continue; rect((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, f.angle, Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])); }
  for (const r of V1.roads) for (const p of r.pts) if (!(r.id === 'pref' && p[2] > 330)) set(p[0], p[2], 3); for (const p of rail) if (Math.abs(p[0]) < 474) set(p[0], p[1], 4); for (const p of V1.paths) for (const q of p.pts) set(q[0], q[1], 3); for (const s of V1.sheds) set(s[0], s[1], 4); for (const q of lock) set(q[0], q[1], 4);
  { const w = V1.hidden.waterfall; set(w.x, w.z, 26); const c = V1.hidden.cave; set(c.x, c.z, 20); const l = V1.hidden.lookout; set(l.x, l.z, 12); const b = V1.hidden.old_bus; set(b.x, b.z, 12); set(-78, -330, 34); set(276, 158, 66); set(276, 100, 60); set(276, 215, 50); void roads; }
  chamfer(d, n); const at = (x, z) => { const i = clamp(Math.round((x + 512) / 2 - 0.5), 0, n - 1), j = clamp(Math.round((z + 512) / 2 - 0.5), 0, n - 1), R = basin(x, z) + 9 * nzf(x / 22, z / 22), dd = d[j * n + i] * 2; const inner = smooth(322, 292, R) * (z > 296 ? smooth(330, 300, z) : 1); return Math.max(inner, smooth(34, 7, dd + 7 * nzf(x / 17, z / 17 + 5))); };
  return { at, d, n };
}
