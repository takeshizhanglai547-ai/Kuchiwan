// 海辺の施設: 漁港の家・番屋・荷さばき所・船・浜の松林・岬の灯台・磯。配置だけを決める
import { smooth, clamp, lerp, nearestOnLine } from '../../src/world/geom.js';
import { rs, nzc, coastKind } from './base.mjs';
export const NEW_SIZE = { banya: [9, 5.6, 7], fish_market: [18, 6.2, 10], lighthouse: [5.2, 15.5, 5.2] };
/** 漁港集落の敷地。h62 は旧位置が海沿いの道と重なるため同じIDのままここへ移す */
export function harborPlots(V1, roads, size) {
  const pref = roads.find((r) => r.id === 'pref'), mk = (id, model, x, side, front, back, y0) => { const [w, , d] = size(model); let p = null; for (const q of pref.pts) if (q[1] > 300 && (!p || Math.abs(q[0] - x) < Math.abs(p[0] - x))) p = q; const y = R2(p.n.y + (y0 ?? 0.35)), z = p[1] - 3.5 - 1.5 - front - d / 2; return { id, model, x, z: R2(z), y, heading: 0, w, d, side, front, back, kind: 'house', gate: [R2(x + 2.2), R2(p[1] - 3.6)], gx: 2.2 }; };
  return [mk('h62', 'house_b', 131, 2.2, 4.4, 1.6), mk('hp0', 'house_a', 150, 2, 4.2, 1.5, 0.5), mk('hp1', 'house_c', 169, 2, 4.4, 1.5, 0.45)];
}
const R2 = (v) => Math.round(v * 100) / 100;
export function placeCoast({ coast, put, gy, SF, SURF, cell, OC, spot, parking, CAPE, HARB, breakwater, slip, roads, rvL }) {
  const r = rs('coastal'), zq = coast.zAt, Q = -1.05;
  // 漁港: 番屋の南を道が通り、荷さばき所は岸壁に面する。干物台は道の折り返しの内側
  put('banya', 105, 358.8, 0, 1, Q); put('fish_market', 135, 362.8, 0, 1, Q);
  const quay = (x) => zq(x); for (let x = 88.5; x <= 159; x += 7.8) put('bollard', x, quay(x) - 0.75, 0, 1, Q + 0.05);
  for (let x = 90; x <= 158; x += 4.2) if (Math.round(x) % 3) put('tire', x, quay(x) + 1.32, 0, 1, Q - 0.9);
  for (const [x, o, h, id, s] of [[97, 3.2, 1.57, 'boat_fishing', 1], [110, 3.3, 1.60, 'boat_fishing', 1.05], [122.5, 3.2, -1.55, 'boat_fishing', 0.92], [136, 3.3, 1.55, 'boat_fishing', 1.0], [147, 2.6, 1.6, 'boat_small', 1], [117, 7.0, 1.52, 'boat_small', 0.95]]) put(id, x, quay(x) + o, h, s, -3);
  put('boat_small', slip.x + 1.5, slip.z - 6.5, 0.10, 1, gy(slip.x + 1.5, slip.z - 6.5)); put('boat_fishing', 91.6, 370.2, 1.5, 0.78, null);
  const nets = [[113.2, 361.2, 0.3], [115.2, 360.4, 1.4], [119.2, 368.8, 2], [121.4, 369.2, 0.5], [99, 362.6, 1.1], [152, 366.5, 0.2]]; for (const [x, z, h] of nets) put('net_pile', x, z, h, r.range(0.85, 1.15));
  for (let i = 0; i < 6; i++) put('fish_rack', 87.6 + (i % 3) * 3.0, 357.4 + Math.floor(i / 3) * 2.6, 0.05 * r.sym(1), 1);
  for (let i = 0; i < 5; i++) put('ice_box', 129 + i * 1.25, 369.2 + (i % 2) * 0.15, r.sym(0.08), 1); for (let i = 0; i < 9; i++) put('crate', 146.5 + (i % 3) * 0.62, 366.4 + Math.floor(i / 3) * 0.5, r.sym(0.1), 1);
  for (let i = 0; i < 8; i++) put('buoy', 111.4 + (i % 4) * 0.95 + r.sym(0.1), 357.2 + Math.floor(i / 4) * 0.95, r.range(0, 6), 0.62); put('lifebuoy', 113.5, 370.6, 3.14, 1); put('lifebuoy', 149.6, 370.4, 3.14, 1); put('drum', 100.2, 361.4, 0, 1); put('drum', 100.4, 360.6, 1, 1); put('jihanki', 118.5, 360.4, 0, 1); put('bench', 121.0, 360.5, 0, 1);
  put('pier', 153, quay(153) + 2.4 + 6.5, 1.57, 1, -3.2);
  for (const [x, z, h, k] of [[114.4, 362.6, 0.4, 'work'], [120.4, 367.4, 2.6, 'work'], [132, 369.6, 3.0, 'work'], [138.5, 369.8, -2.6, 'work'], [112, 370, 0, 'chat'], [113.1, 369.4, 2.7, 'chat'], [91.5, 361.6, 3.1, 'work']]) spot(k, x, z, h); parking.push({ x: 124.5, z: 363, heading: 3.1, types: ['keitora'], owner: 'harbor' }, { x: 154, z: 361.5, heading: 3.14, types: ['keivan', 'keitora'], owner: 'harbor' });
  // 沖の浮標
  for (const [x, z] of [[62, 424], [98, 462], [20, 470], [-60, 455]]) put('buoy', x, z, r.range(0, 6), 1, -3.35);
  // 防波堤と消波ブロック
  for (const [bi, B] of breakwater.entries()) for (let i = 0; i < B.length - 1; i++) { const a = B[i], b = B[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, s = bi ? 1 : -1, nx = dz * -s * -1, nz = dx * s * -1; for (let t = 1; t < L; t += 1.75) for (let k = 0; k < 3; k++) { const o = 4.4 + k * 1.65 + r.sym(0.3), x = a[0] + dx * (t + r.sym(0.4)) + nx * o, z = a[1] + dz * (t + r.sym(0.4)) + nz * o; if (coast.zAt(x) - z > -1.5) continue; put('tetrapod', x, z, r.range(0, 6), r.range(0.92, 1.1), -2.35 - k * 1.05 + r.sym(0.25)); } }
  // 浜: 流木・海藻干し・黒松の防風林・ハマの草
  for (let i = 0; i < 26; i++) { const x = r.range(-160, 58), c = 15.5 + r.sym(2.2) + 3 * r.next() ** 3; put('driftwood', x, zq(x) - c, r.sym(0.7) + (r.chance(0.5) ? 0 : 3.14), r.range(0.45, 1.25)); }
  for (let i = 0; i < 6; i++) put('seaweed_rack', 28 + i * 4.6, zq(28 + i * 4.6) - 24, 0.12, 1); for (const [x, c, h] of [[40, 19, 0.3], [44.5, 20, -0.15], [-32, 21, 0.5]]) put('boat_small', x, zq(x) - c, h, 1);
  const clear = (x, z, m) => { for (const q of roads) if (nearestOnLine(q.pts, x, z).d < q.width / 2 + m) return false; for (const l of rvL) if (nearestOnLine(l, x, z).d < 15) return false; const c = cell(x, z); return c >= 0 && (OC[c] === 0 || OC[c] === 7); };
  for (let x = -150; x < 72; x += 3.6) for (let k = 0; k < 4; k++) { const c = 41 + k * 4.6 + r.sym(1.7), X = x + r.sym(1.6), z = zq(X) - c; if (r.chance(0.2) || !clear(X, z, 1.5) || Math.abs(X + 40) < 7) continue; put('kuromatsu', X, z, r.range(0, 6), r.range(0.72, 1.35)); }
  for (let i = 0; i < 230; i++) { const x = r.range(-160, 66), c = r.range(20, 56), z = zq(x) - c; if (!clear(x, z, 0.6)) continue; put(r.chance(0.25) ? 'susuki' : r.chance(0.5) ? 'wild_a' : 'shrub_b', x, z, r.range(0, 6), r.range(0.5, 1)); }
  // 岬
  put('lighthouse', CAPE.x - 1.5, CAPE.z + 6.5, 3.14 * 0.75, 1); put('bench', CAPE.x + 6, CAPE.z + 6.6, 0.2, 1); put('bench', CAPE.x + 8.6, CAPE.z + 5.4, 0.5, 1); put('signboard', CAPE.x + 4.5, CAPE.z - 6.5, 2.6, 1); for (let i = 0; i < 13; i++) { const t = -1.15 + i * 0.185; put('fence', CAPE.x + Math.sin(t) * 10.8, CAPE.z + Math.cos(t) * 10.8, t, 1); } parking.push({ x: CAPE.x + 9.5, z: CAPE.z - 5, heading: 2.2, types: ['scooter', 'keitora'], owner: 'cape' }); spot('sit', CAPE.x + 6, CAPE.z + 6.8, 0.2); spot('chat', CAPE.x + 2, CAPE.z - 2, 1);
  // 磯: 崖下の岩塊・離れ岩・岩棚
  const st = [[-398, 484, 1.15], [-352, 486, 0.8], [-432, 489, 0.95], [-300, 452, 0.55], [488, 462, 0.7], [-446, 496, 0.6], [-412, 498, 0.7]]; for (const [x, z, s] of st) if (gy(x, z) < -2.4) put('sea_stack', x, z, r.range(0, 6), s, Math.min(gy(x, z), -3.6) - 0.6 * s);
  for (let i = 0; i < 900; i++) { const x = r.range(-508, 508), K = coastKind(x), w = K.cliff + 0.55 * K.rocky; if (r.next() > w || nearestOnLine(rvL[1], x, zq(x)).d < 12 || (x > 66 && x < 170)) continue; const d = r.range(-9, 15), z = zq(x) + d, y = gy(x, z); if (z > 509 || y < -4.6 || y > 6) continue; const k = r.next(), n = nzc(x / 12, z / 12), s = lerp(0.35, 1.35, r.next() ** 2) * (0.8 + 0.5 * K.cliff), id = k < 0.3 ? 'boulder_a' : k < 0.55 ? 'boulder_b' : k < 0.8 ? 'boulder_c' : 'rock_flat'; if (n < -0.25) continue; const rot = r.range(0, 6); let lo = y; for (let q = 0; q < 8; q++) lo = Math.min(lo, gy(x + Math.cos(q * 0.785) * 1.35 * s, z + Math.sin(q * 0.785) * 1.35 * s)); if (y - lo > 0.95 * s) continue; /* 崖の斜面に張り出す岩は置かない */ put(id, x, z, rot, s, Math.min(y - 0.32 * s, lo - 0.05 * s)); }
  void HARB; void SF; void SURF; void smooth; void clamp;
}
/** 川べり: 岩・葦・苔岩・川原の礫 */
export function placeRivers({ rivers, waterRocks, put, gy, cell, OC, WETat }) {
  const r = rs('riverside'); for (const [x, y, z, q] of waterRocks) { if (q < 0.45) continue; const k = r.next(), id = k < 0.36 ? 'boulder_a' : k < 0.7 ? 'boulder_b' : 'boulder_c', R = { boulder_a: 1.15, boulder_b: 0.85, boulder_c: 1.3 }[id]; put(id, x, z, r.range(0, 6), q / R, Math.min(y - q * 0.75, gy(x, z) + 0.1)); }
  for (const R of rivers) for (let i = 1; i < R.pts.length - 1; i++) { const p = R.pts[i], big = R.id === 'yae'; for (const s of [-1, 1]) {
    const at = (d) => { const o = p.off + s * (p.w + d); return [p.x - p.tz * o + r.sym(0.9), p.z + p.tx * o + r.sym(0.9)]; }, ok = (q) => { const c = cell(...q); return c >= 0 && (OC[c] === 0 || OC[c] === 2 || OC[c] === 7) && !(OC[c] === 1); };
    if (r.next() < (big ? 0.55 : 0.4) * p.rk + 0.03) { const q = at(r.range(-0.3, big ? 4.5 : 1.6)); if (ok(q)) put(r.chance(0.45) ? 'moss_rock' : r.chance(0.5) ? 'boulder_b' : 'boulder_c', ...q, r.range(0, 6), r.range(0.35, 1.2) * (big ? 1 : 0.7), gy(...q) - 0.2); }
    if (p.rk < 0.4 && nzc(p.x / 23 + s * 5, p.z / 23) > 0.0) for (let k = 0; k < 2; k++) { const q = at(r.range(-0.2, big ? 2.4 : 0.9)); if (ok(q) && gy(...q) < p.y + 0.9) put(r.chance(0.78) ? 'reed' : 'susuki', ...q, r.range(0, 6), r.range(0.6, 1.05)); }
    if (p.rk > 0.4 && r.chance(0.4)) { const q = at(p.bf - p.w + r.range(0.4, 3)); if (ok(q)) put('fern', ...q, r.range(0, 6), r.range(0.8, 1.4)); }
  } }
  void WETat;
}
