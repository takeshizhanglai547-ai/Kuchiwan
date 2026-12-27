// 道路網: 点列・縦断・橋。既存区間の高さは測量値に固定する
import { resample, smooth, clamp, lerp } from '../../src/world/geom.js';
import { V1, near2 } from './base.mjs';
export const LANES = [
  { id: 'lane_ume', name: '鬼塚前の小路', width: 3, surface: 'concrete', lanes: 1, points: [[-30, 20], [-37, 44], [-41, 62], [-40, 82], [-38, 100]] },
  { id: 'lane_mid', name: '地蔵小路', width: 2.8, surface: 'concrete', lanes: 1, points: [[-30, 20], [-34, -8], [-32, -41.5]] },
  { id: 'lane_east', name: '東の小路', width: 3, surface: 'asphalt', lanes: 1, points: [[25, 0], [70, 2], [111, 6]] },
  { id: 'lane_north', name: '棚田の道', width: 3, surface: 'dirt', lanes: 1, points: [[25, -120], [-20, -128], [-70, -140], [-112, -168], [-120, -225], [-88, -268], [-30, -282], [20, -290]] },
  { id: 'lane_south', name: '駅裏の道', width: 3.2, surface: 'asphalt', lanes: 1, points: [[85, 290], [30, 300], [-30, 304], [-90, 320]] },
  { id: 'station_sq', name: '駅前通り', width: 5, surface: 'asphalt', lanes: 2, points: [[62, 234], [40, 233], [16, 226], [6, 200], [36, 190]] },
  { id: 'race_in', name: '競馬場入口', width: 4.5, surface: 'asphalt', lanes: 1, points: [[330, 10], [350, 55], [354, 110], [350, 160], [347, 190]] },
  { id: 'west_farm', name: '川向こうの農道', width: 3, surface: 'dirt', lanes: 1, points: [[-190, 92], [-186, 50], [-184, 5], [-186, -56.5]] },
];
/** 漁港へ下る道: 県道の曲がりの外側から西へ下り、折り返して岸壁の広場へ出る（高低差4m・1割強） */
const HARBOR = [[104.4, 336.8], [96.2, 346.2], [86.5, 352.6], [78.6, 354.6], [74.9, 359], [77.6, 363.2], [85.5, 365.2], [97, 366.2], [109, 366.6]];
/** 浜の道は県道の直線部に斜めに取り付ける。漁港の道は上の線 */
const ENDS = { harbor: () => HARBOR, beach: (p) => [...p.slice(0, 4), [58, 352], [74, 343.6], [84, 332.5], [88.9, 322]] };
/** 新しい区間の計画高 [道のり割合, 高さ] */
const PLAN = { beach: [[0, 2.4], [0.25, 1.6], [0.6, 1.7], [1, 2.3]], harbor: [[0, 3.0], [0.07, 2.85], [0.68, -1.05], [1, -1.05]], cape: [[0, 2.4], [0.1, 1.9], [0.32, 1.9], [0.5, 7], [0.72, 14], [0.9, 18.6], [1, 19.6]], pref: [[0.80, 3.1], [0.835, 2.5], [0.865, 2.3], [0.9, 2.4], [0.93, 2.7], [0.955, 2.5], [0.975, 2.6], [1, 4]] };
export function makeRoads(roadsIn, rivers, rail) {
  const roads = [...roadsIn.roads, ...LANES].map((r) => (ENDS[r.id] ? { ...r, points: ENDS[r.id](r.points) } : r)).map((r) => ({ ...r, pts: resample(r.points, 2) })), nodes = [];
  for (const r of roads) { const old = V1.roads.find((q) => q.id === r.id), op = old?.pts.map((p) => [p[0], p[2], p[1]]); let S = 0; const L = r.pts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]) : 0), 0);
    r.pts.forEach((p, i) => { if (i) S += Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]); const n = p.n = { x: p[0], z: p[1], nb: [], fix: false, y: 2, w: r.width }; p.out = Math.max(Math.abs(p[0]), Math.abs(p[1])) > 474; if (op) { const q = near2(op, p[0], p[1]); if (q.d < 0.35 && !(r.id === 'pref' && p[1] > 296)) { n.fix = true; n.y = lerp(op[q.i][2], op[q.i + 1][2], q.t); } } if (!n.fix) { const pl = PLAN[r.id], t = S / L; if (pl) { let k = 0; while (k < pl.length - 2 && pl[k + 1][0] <= t) k++; n.y = lerp(pl[k][1], pl[k + 1][1], r.id === 'harbor' ? clamp((t - pl[k][0]) / (pl[k + 1][0] - pl[k][0]), 0, 1) : smooth(pl[k][0], pl[k + 1][0], t)); n.b = n.y; } else { const e = r.pts.slice(0, i).reverse().find((o) => o.n?.fix); n.y = e ? e.n.y : 3; n.b = n.y; } } nodes.push(n); }); }
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) { r.pts[i].n.nb.push(r.pts[i - 1].n); r.pts[i - 1].n.nb.push(r.pts[i].n); }
  for (const r of roads) for (const e of [r.pts[0], r.pts[r.pts.length - 1]]) { let b = null, bd = 9; for (const q of roads) if (q !== r) for (const p of q.pts) { const d = Math.hypot(p[0] - e[0], p[1] - e[1]); if (d < bd) { bd = d; b = p; } } if (b) { if (b.n.fix && !e.n.fix) { e.n.fix = true; e.n.y = b.n.y; } else if (e.n.fix && !b.n.fix) { b.n.fix = true; b.n.y = e.n.y; } else if (!e.n.fix) { e.n.y = b.n.y; e.n.fix = b.n.fix = true; } } }
  // 橋
  const bridges = []; const rv = rivers.map((R) => R.pts.map((p) => [p.x, p.z]));
  for (const r of roads) rivers.forEach((R, ri) => { let s = -1, dk = 0; const T = r.pts.map((p) => { const q = near2(rv[ri], p[0], p[1]), a = R.pts[q.i]; const end = q.i === 0 || q.i >= R.pts.length - 3; return { d: q.d, a, end }; }); r.pts.forEach((p, i) => { const { d, a, end } = T[i], on = !p.out && !end && d < a.hw + (ri === 0 ? 5 : ri === 1 ? 3.6 : 1.5) && p.n.y > a.y + 0.2; if (on) { if (s < 0) { s = i; dk = 0; } dk = Math.max(dk, a.y + (ri < 2 ? 2.6 : 1.0)); } if (s >= 0 && (!on || i === r.pts.length - 1)) { const e = on ? i : i - 1; if (T.slice(s, e + 1).some((t) => t.d < t.a.hw * 0.7)) { let y = r.id === 'pref' || r.id === 'cape' ? Math.max(dk, ...r.pts.slice(s, e + 1).map((q) => q.n.y)) : dk; for (let k = s; k <= e; k++) if (r.pts[k].n.fix) y = Math.max(...r.pts.slice(s, e + 1).map((q) => q.n.y)); for (let k = s; k <= e; k++) { const q = r.pts[k]; if (!q.n.fix) { q.n.y = y; q.n.b = y; q.n.fix = true; } q.bridge = true; } bridges.push({ r, s, e, river: R.id }); } s = -1; } }); });
  // 合流部: 格下の道は、格上の道に重なる・すぐ脇を走る間その高さに揃え、離れてから計画高へ戻す
  const relax = () => { for (let it = 0; it < 500; it++) for (const n of nodes) { if (n.fix) continue; let s = 0; for (const m of n.nb) s += m.y; n.y = lerp(s / n.nb.length, n.b, 0.05); } };
  relax(); { const RANK = ['pref', 'main'], rk = (r) => (RANK.includes(r.id) ? 0 : r.points && LANES.some((l) => l.id === r.id) && !PLAN[r.id] ? 1 : PLAN[r.id] ? 2 : 1); for (const id of ['lane_south', 'beach', 'harbor', 'cape']) { const r = roads.find((q) => q.id === id); if (!r) continue; for (const p of r.pts) { if (p.bridge) continue; let best = null, bd = 0; for (const o of roads) { if (o === r || rk(o) > rk(r) || (rk(o) === rk(r) && o.id > r.id && o.id !== 'beach')) continue; const L2 = o.pts.map((q) => [q[0], q[1]]), q = near2(L2, p[0], p[1]), m = (o.width + r.width) / 2 + 1.2; if (q.d < m && (!best || q.d < bd)) { bd = q.d; const j = Math.min(q.i + 1, o.pts.length - 1); best = lerp(o.pts[q.i].n.y, o.pts[j].n.y, q.t); } } if (best !== null) { p.n.y = best; p.n.fix = true; } } relax(); } }
  for (let it = 0; it < 0; it++) for (const n of nodes) { if (n.fix) continue; let s = 0; for (const m of n.nb) s += m.y; n.y = lerp(s / n.nb.length, n.b, 0.05); }
  // 県道の海沿いの曲がりは片勾配(最大7%)
  { const P = roads.find((r) => r.id === 'pref').pts, K = P.map((p, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(P.length - 1, i + 2)], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], l = Math.hypot(...u) * Math.hypot(...v) || 1; return p[1] > 296 && !p.out ? -(u[0] * v[1] - u[1] * v[0]) / l / 4 : 0; }); let e = K; for (let q = 0; q < 6; q++) e = e.map((v, i) => (e[Math.max(0, i - 1)] + 2 * v + e[Math.min(e.length - 1, i + 1)]) / 4); P.forEach((p, i) => { p.bank = clamp(e[i] * 2.6, -0.07, 0.07); if (Math.abs(p.bank) < 0.006 || p.bridge) p.bank = 0; }); }
  const rb = []; rivers.forEach((R, ri) => { let s = -1; rail.forEach((p, i) => { const q = near2(rv[ri], p[0], p[1]), a = R.pts[q.i], on = q.d < a.hw + (ri === 0 ? 5 : 3.6) && q.i > 1 && q.i < R.pts.length - 3; if (on && s < 0) s = i; if (!on && s >= 0) { rb.push({ s, e: i - 1, river: R.id }); s = -1; } }); });
  return { roads, bridges, railBridges: rb };
}
void clamp;
