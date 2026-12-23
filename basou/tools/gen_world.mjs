#!/usr/bin/env node
// 八重咲村の決定的生成: data/world.json + data/heightmap.bin + data/surface.bin
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { RandomStream, hashString } from '../src/core/rng.js';
import { makeNoise, HeightGrid, resample, nearestOnLine, inPoly, smooth, clamp, lerp, SURF, trackPoint } from '../src/world/geom.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const pois = J('pois.json'), roadsIn = J('roads.json');
let models = {}; try { models = J('models.json'); } catch { /* 造形が未着なら公称寸法 */ }
const rs = (n) => new RandomStream(hashString('basou:' + n));
const R1 = (v) => Math.round(v * 10) / 10, R2 = (v) => Math.round(v * 100) / 100, R3 = (v) => Math.round(v * 1000) / 1000;
const POI = Object.fromEntries(pois.pois.map((p) => [p.id, p]));

// ---- 公称寸法 [w,h,d]（models.json があれば上書き）
const SIZE = {
  house_ume: [15, 6, 10], house_kiyo: [11, 5.5, 8], house_a: [11, 7, 8], house_b: [12, 5, 8], house_c: [10, 7, 8], house_d: [13, 6, 9], villa: [22, 9, 14], koban: [7, 4, 6], store: [12, 4.5, 9], ja_market: [16, 5, 8], clinic: [13, 5, 9], pawn: [7, 7, 8],
  station: [16, 5.5, 12], shrine_hall: [10, 8, 9], torii: [6, 6, 1], school: [32, 9, 10], grandstand: [40, 10, 12], bathhouse: [14, 14, 12], garage: [12, 5.5, 9], gasstand: [14, 5.5, 10], shed: [4, 2.6, 3], greenhouse: [5.4, 3, 20], warehouse: [14, 7, 10], shop_a: [7, 6.5, 8], shop_b: [7, 6.5, 8], stall: [2.6, 2.6, 2], yagura: [5, 6, 5], bus: [2.4, 3, 9],
};
// 未着モデルの代用品にも使う寸法
Object.assign(SIZE, { denchu: [2, 10, 0.4], curve_mirror: [0.9, 3, 0.3], jihanki: [1.1, 1.85, 0.75], post: [0.5, 1.4, 0.5], gomi_net: [2, 1.2, 1], gomi_bag: [0.6, 0.5, 0.6], jizo: [0.5, 1, 0.45], bench: [1.6, 0.8, 0.5], busstop: [0.5, 2.3, 0.5], signboard: [1.4, 1.8, 0.15], guardrail: [4, 0.8, 0.2], fence: [2, 1, 0.08], blockwall: [2, 1.4, 0.15], bamboo_pole: [3, 1.8, 0.5], laundry: [2.6, 1.8, 0.4], kakashi: [1.4, 1.7, 0.4], mujin: [1.6, 1.9, 0.8], bonsai: [0.5, 0.5, 0.4], planter: [0.7, 0.45, 0.3], bucket: [0.32, 0.32, 0.32], crate: [0.5, 0.32, 0.36], melon_box: [0.5, 0.25, 0.35], tire: [0.65, 0.2, 0.65], cone: [0.38, 0.7, 0.38], barricade: [1.2, 0.9, 0.5], drum: [0.6, 0.9, 0.6], lpgas: [0.8, 1.3, 0.4], lantern: [0.8, 1.9, 0.8], saisen: [1.2, 0.8, 0.6], bell: [0.4, 0.4, 0.4], goal_gate: [0.25, 0.22, 0.03], crossing: [1, 3.2, 0.5], haystack: [1.2, 1.6, 1.2], chochin: [0.3, 0.5, 0.3], taiko: [0.9, 1, 0.8], goldbar: [0.25, 0.06, 0.08], safe: [0.7, 0.9, 0.6], tea_set: [0.4, 0.15, 0.3], sugi: [4.4, 15, 4.4], matsu: [6, 10, 6], broadleaf_a: [7, 9, 7], broadleaf_b: [6, 8, 6], sakura: [7, 7, 7], take: [2.4, 11, 2.4], bush: [1.4, 1.1, 1.4], hedge: [1.6, 1.3, 0.7], susuki: [1.2, 1.7, 1.2], rock_a: [1.5, 1, 1.3], rock_b: [2.2, 1.6, 1.8], persimmon: [4, 4.5, 4], flower_a: [0.3, 0.5, 0.3], flower_b: [0.5, 0.45, 0.5], cabbage: [0.5, 0.3, 0.5], daikon_plant: [0.4, 0.4, 0.4], negi: [0.2, 0.6, 0.2], train: [2.8, 3.8, 18] });
const size = (id) => { const m = models?.[id]?.size || models?.models?.[id]?.size; return m && m[0] > 0.3 ? m : SIZE[id] || [1, 1, 1]; };
const fwd = (h) => [Math.sin(h), Math.cos(h)];
/** ローカル(右x, 前z) → 世界 */
const L2W = (o, x, z) => { const s = Math.sin(o.h), c = Math.cos(o.h); return [o.x + x * c + z * s, o.z - x * s + z * c]; };

// ---- 道路
const LANES = [
  { id: 'lane_ume', name: '鬼塚前の小路', width: 3, surface: 'concrete', lanes: 1, points: [[-30, 20], [-37, 44], [-41, 62], [-40, 82], [-38, 100]] },
  { id: 'lane_mid', name: '地蔵小路', width: 2.8, surface: 'concrete', lanes: 1, points: [[-30, 20], [-34, -8], [-32, -41.5]] },
  { id: 'lane_east', name: '東の小路', width: 3, surface: 'asphalt', lanes: 1, points: [[25, 0], [70, 2], [111, 6]] },
  { id: 'lane_north', name: '棚田の道', width: 3, surface: 'dirt', lanes: 1, points: [[25, -120], [-20, -128], [-70, -140], [-112, -168], [-120, -225], [-88, -268], [-30, -282], [20, -290]] },
  { id: 'lane_south', name: '駅裏の道', width: 3.2, surface: 'asphalt', lanes: 1, points: [[85, 290], [30, 300], [-30, 304], [-90, 320]] },
  { id: 'station_sq', name: '駅前通り', width: 5, surface: 'asphalt', lanes: 2, points: [[62, 234], [40, 233], [16, 226], [6, 200], [36, 190]] },
  { id: 'race_in', name: '競馬場入口', width: 4.5, surface: 'asphalt', lanes: 1, points: [[330, 10], [350, 55], [354, 110], [350, 160], [347, 190]] },
  { id: 'west_farm', name: '川向こうの農道', width: 3, surface: 'dirt', lanes: 1, points: [[-190, 92], [-186, 50], [-184, 5], [-186, -56.5]] },
];
const roads = [...roadsIn.roads, ...LANES].map((r) => ({ ...r, pts: resample(r.points, 2) }));
const river = resample(pois.river.points, 4), rail = resample(pois.railway.points, 4);
const RW = pois.river.width, RL = pois.river.level;
const race = { cx: 262, cz: 165, r: 36, straight: 48, width: 13 };
const dRace = (x, z) => { const dz = Math.max(0, Math.abs(z - race.cz) - race.straight); return Math.hypot(x - race.cx, dz) - race.r; };   // 中心線からの符号付き距離
const HID = { cave: { x: -330, z: 40, h: 1.35 }, waterfall: { x: -226, z: -318, h: 1.2 }, old_bus: { x: 142, z: -300, h: 0.6 }, lookout: { x: 296, z: -262, h: -2.4 } };
const PATHS = [
  { id: 'p_school', w: 3, s: 'dirt', pts: [[-184, 92], [-176, 108], [-180, 128], [-190, 142]] }, { id: 'p_gate', w: 2.5, s: 'dirt', pts: [[-176, 108], [-164, 116]] },
  { id: 'p_cave', w: 1.8, s: 'dirt', pts: [[-232, 20], [-262, 26], [-292, 32], [-322, 41]] },
  { id: 'p_fall', w: 1.8, s: 'dirt', pts: [[-120, -225], [-140, -238], [-178, -262], [-196, -292], [-214, -312]] },
  { id: 'p_bus', w: 2.2, s: 'dirt', pts: [[20, -290], [60, -286], [104, -290], [136, -297]] },
  { id: 'p_look', w: 1.8, s: 'dirt', pts: [[214, -148], [236, -150], [255, -160], [262, -188], [276, -215], [300, -236], [298, -256]] },
  { id: 'p_site', w: 5, s: 'dirt', pts: [[-44, -334], [-62, -330], [-90, -326]] },
  { id: 'p_villa', w: 5, s: 'gravel', pts: [[215, -160], [215.5, -170]] }, { id: 'p_shrine', w: 3.2, s: 'gravel', pts: [[-250, -168], [-253, -176]] },
];
for (const p of PATHS) p.pl = resample(p.pts, 2);

// ---- 高さの土台
const nz = makeNoise('height'), nz2 = makeNoise('detail'), nzf = makeNoise('forest');
const riverD = (x, z) => nearestOnLine(river, x, z).d;
const VR = (s) => 9.2 * clamp((s - 6) / 116, 0, 1);   // 見晴らし坂の登り(m)
function basin(x, z) {   // 盆地の半径（競馬場側を膨らませる）
  const bump = 120 * Math.exp(-(((x - 285) / 120) ** 2 + ((z - 150) / 125) ** 2)) + 60 * Math.exp(-(((x + 62) / 70) ** 2 + ((z + 335) / 50) ** 2));
  return Math.hypot(x, z * 1.02) - bump + nz.fbm(x / 130, z / 130, 3) * 46;
}
const CORR = [...roads.filter((r) => r.id === 'pref' || r.id === 'main').map((r) => r.pts.filter((_, i) => i % 6 === 0 || i === r.pts.length - 1)), rail.filter((_, i) => i % 3 === 0 || i === rail.length - 1)];
function baseH(x, z, dr) {
  const R = basin(x, z), m = smooth(318, 500, R), edge = smooth(300, 420, R);
  let y = 0.4 + 2.6 * smooth(14, 190, dr) + nz.fbm(x / 90, z / 90, 3) * 0.9;
  y += 7.5 * smooth(-120, -330, z) * smooth(12, 60, dr) * smooth(-260, -40, x);          // 北の棚田
  y += 3.5 * smooth(110, 205, x) * smooth(120, -20, z) * smooth(-90, -20, z);              // 東の段々田
  { const t = clamp(((x - 200) * 26 + (z + 30) * -175) / (26 * 26 + 175 * 175), 0, 1), d = Math.hypot(x - 200 - 26 * t, z + 30 + 175 * t); y += VR(t * 177) * Math.exp(-((d / 60) ** 2.6)); }   // 見晴らし坂と西園寺邸の尾根
  y += 12 * Math.exp(-((((x + 266) / 52) ** 2 + ((z + 204) / 34) ** 2) ** 1.4));              // 神社の丘
  const ridge = nz.ridge(x / 300 + 3.1, z / 300 - 1.7, 2) * 0.8 + 0.2 * nz.ridge(x / 90, z / 90 + 4, 2);
  y += m * (26 + 78 * ridge) + edge * 4 * nz.fbm(x / 60, z / 60, 2) + m * 3 * nz.fbm(x / 26 + 9, z / 26, 2);
  if (R > 290) { let d = 1e9; for (const L of CORR) d = Math.min(d, nearestOnLine(L, x, z).d); const q = Math.max(0, d - 11); y = Math.min(y, 4.2 + Math.max(0, R - 330) * 0.045 + q * 0.5 + q * q * 0.006); }
  const valley = smooth(14, 120, dr); y = lerp(Math.min(y, 1.2 + dr * 0.12), y, valley);         // 川筋の谷
  return y;
}
const H = new HeightGrid(), N = H.n;
const DR = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = -512 + i * 2, z = -512 + j * 2, k = j * N + i; DR[k] = riverD(x, z); H.h[k] = baseH(x, z, DR[k]); }
const base = new HeightGrid(N, 2, H.h.slice());
const stamp = (x0, z0, x1, z1, fn) => { const i0 = clamp(Math.floor((x0 + 512) / 2), 0, N - 1), i1 = clamp(Math.ceil((x1 + 512) / 2), 0, N - 1), j0 = clamp(Math.floor((z0 + 512) / 2), 0, N - 1), j1 = clamp(Math.ceil((z1 + 512) / 2), 0, N - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(-512 + i * 2, -512 + j * 2, j * N + i); };

// ---- 競馬場の平地
const RACE_Y = 2.6;
stamp(190, 45, 385, 262, (x, z, k) => { const dx = Math.max(0, x - 366, 208 - x), dz = Math.max(0, 60 - z, z - 256), d = Math.hypot(dx, dz); H.h[k] = lerp(RACE_Y, H.h[k], smooth(0, 26, d)); });

// ---- 道路の縦断（全体を一つの格子として緩和）
const jkey = new Map(), nodes = [];
const nodeAt = (x, z) => { const s = roadsIn.snap; for (const n of nodes) if (n.end && Math.hypot(n.x - x, n.z - z) < s * 0.5) return n; return null; };
for (const r of roads) for (const p of r.pts) p.n = null;
for (const r of roads) r.pts.forEach((p, i) => {
  p.n = { x: p[0], z: p[1], y: H.at(p[0], p[1]), nb: [], w: r.width };
  p.n.dr = riverD(p[0], p[1]); p.n.bridge = p.n.dr < RW / 2 + 5; if (p.n.dr < 26) p.n.y = 1.75; p.out = Math.max(Math.abs(p[0]), Math.abs(p[1])) > 474; p.n.b = p.n.y; p.n.out = p.out; nodes.push(p.n);
});
for (const r of roads) for (let i = 1; i < r.pts.length; i++) { r.pts[i].n.nb.push(r.pts[i - 1].n); r.pts[i - 1].n.nb.push(r.pts[i].n); }
for (const r of roads) for (const e of [r.pts[0], r.pts[r.pts.length - 1]]) {   // 端点を他路線の最寄り点に接続
  let b = null, bd = 9; for (const q of roads) if (q !== r) for (const p of q.pts) { const d = Math.hypot(p[0] - e[0], p[1] - e[1]); if (d < bd) { bd = d; b = p; } }
  if (b) { e.n.nb.push(b.n); b.n.nb.push(e.n); e.n.join = b.n; }
}
const railY = 3.0, crossN = [];
for (const n of nodes) { const q = nearestOnLine(rail, n.x, n.z); if (q.d < 7) { n.b = railY; n.hard = q.d < 4; crossN.push(n); } }
{ const v = roads.find((r) => r.id === 'villa'), y0 = 3.4; let s = 0; v.pts.forEach((p, i) => { if (i) s += Math.hypot(p[0] - v.pts[i - 1][0], p[1] - v.pts[i - 1][1]); if (s > 14) { p.n.b = lerp(y0, 12.05, clamp((s - 8) / 116, 0, 1)); p.n.k = 0.3; } }); }
for (let it = 0; it < 900; it++) for (const n of nodes) { let s = 0; for (const m of n.nb) s += m.y; const k = n.hard ? 0.7 : n.out ? 0 : n.dr < 26 ? 0.25 : n.k || 0.012; n.y = lerp(s / n.nb.length, n.b, k); if (n.join && it % 3 === 0) n.y = n.join.y = (n.y + n.join.y) / 2; }

// ---- 占有マップ 1m: 1=道路 2=川 3=線路 4=建物敷地 5=畑 6=競馬場 7=小道
const OC = new Uint8Array(1024 * 1024), SF = new Uint8Array(1024 * 1024);
const cell = (x, z) => { const i = Math.floor(x + 512), j = Math.floor(z + 512); return i < 0 || j < 0 || i > 1023 || j > 1023 ? -1 : j * 1024 + i; };
const disc = (A, x, z, r, v, over = true) => { const r2 = r * r; for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { const dx = i + 0.5 - x, dz = j + 0.5 - z; if (dx * dx + dz * dz <= r2) { const c = cell(i + 0.5, j + 0.5); if (c >= 0 && (over || !A[c])) A[c] = v; } } };
const line = (A, pts, r, v, over = true) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) disc(A, lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), r, v, over); } };
const obb = (o, w, d, fn, m = 0) => { const r = Math.hypot(w, d) / 2 + m + 1; for (let j = Math.floor(o.z - r); j <= o.z + r; j++) for (let i = Math.floor(o.x - r); i <= o.x + r; i++) { const px = i + 0.5 - o.x, pz = j + 0.5 - o.z, s = Math.sin(o.h), c = Math.cos(o.h), lx = px * c - pz * s, lz = px * s + pz * c; if (Math.abs(lx) <= w / 2 + m && Math.abs(lz) <= d / 2 + m) { const q = cell(i + 0.5, j + 0.5); if (q >= 0) fn(q, lx, lz, i + 0.5, j + 0.5); } } };
const free = (o, w, d, m = 0) => { let ok = true, n = 0; obb(o, w, d, (q) => { n++; if (OC[q]) ok = false; }, m); return ok && n > 0; };
for (const r of roads) line(OC, r.pts, r.width / 2 + 1.1, 1);
line(OC, river, RW / 2 + 7, 2); line(OC, rail, 4.5, 3); for (const p of PATHS) line(OC, p.pl, p.w / 2 + 0.6, 7);
for (let z = 70; z < 262; z++) for (let x = 212; x < 312; x++) if (dRace(x, z) < race.width / 2 + 3) { const c = cell(x + 0.5, z + 0.5); OC[c] = 6; }
{ const c = POI.spawn || pois.spawn; void c; }

const walls = [];
// ---- 建物の敷地（pad: 高さを均す）
const inst = {}, pads = [], drives = [], plots = [];
const put = (id, x, z, ry = 0, s = 1, y = null, tag = null) => { (inst[id] ||= []).push({ x, z, ry, s, y, tag }); };
const roadNear = (x, z, maxd = 80) => { let b = null, bd = maxd; for (const r of roads) for (let i = 0; i < r.pts.length; i++) { const p = r.pts[i], d = Math.hypot(p[0] - x, p[1] - z) - r.width / 2; if (d < bd) { bd = d; b = { r, i, p, d }; } } return b; };
const addPad = (o, w, d, y, blend = 5) => pads.push({ ...o, w, d, y, blend });
const POI_B = { ume_house: 'house_ume', kiyo_house: 'house_kiyo', sato_house: 'house_a', gondo_house: 'house_d', yoshida_house: 'house_c', villa: 'villa', koban: 'koban', store: 'store', ja: 'ja_market', clinic: 'clinic', pawn: 'pawn', station: 'station', shrine: 'shrine_hall', school: 'school', racetrack: 'grandstand', bathhouse: 'bathhouse', garage: 'garage', gasstand: 'gasstand' };
const YARD = { ume_house: [8, 13, 4], kiyo_house: [5, 8, 3], sato_house: [5, 7, 3], gondo_house: [5, 6, 3], yoshida_house: [5, 7, 3], villa: [21, 20, 11], koban: [3, 5, 2], store: [5, 6, 3], ja: [6, 9, 3], clinic: [5, 6, 3], pawn: [2, 4, 2], station: [14, 8, 1.2], shrine: [14, 9, 5], school: [10, 34, 6], racetrack: [14, 6, 18], bathhouse: [5, 8, 3], garage: [6, 8, 4], gasstand: [6, 9, 3] };
const FIXY = { villa: 12.2, shrine: 9.4, station: 2.95, racetrack: RACE_Y };
for (const p of pois.pois) {
  const id = POI_B[p.id]; const o = { x: p.x, z: p.z, h: p.heading };
  if (!id) continue;
  const [w, , d] = size(id), [side, front, back] = YARD[p.id], c = L2W(o, 0, (front - back) / 2), pw = w + side * 2, pd = d + front + back;
  const f = L2W(o, 0, d / 2 + 1), rn = roadNear(f[0], f[1], 90);
  let y = FIXY[p.id] ?? (rn ? rn.p.n.y + 0.12 + Math.min(0.5, rn.d * 0.015) : H.at(p.x, p.z));
  addPad({ x: c[0], z: c[1], h: o.h }, pw, pd, y, p.id === 'villa' || p.id === 'shrine' ? 12 : 5);
  put(id, p.x, p.z, p.heading, 1, y, p.id); plots.push({ id: p.id, model: id, ...o, w, d, side, front, back, y, poi: true, kind: p.kind });
  obb({ x: c[0], z: c[1], h: o.h }, pw, pd, (q) => { if (OC[q] === 0 || OC[q] === 7) OC[q] = 4; });
  if (rn && p.id !== 'villa' && p.id !== 'shrine') {   // 玄関から最寄り道路へ
    const wd = { store: 9, gasstand: 12, garage: 8, ja: 8, clinic: 7, koban: 5, station: 8, bathhouse: 5, racetrack: 5, school: 0 }[p.id] ?? 3.2;
    const hm = p.kind === 'home', gx = (hashString('gate' + p.id) & 1 ? 1 : -1) * w * 0.175; if (hm) { plots.at(-1).gx = gx; const q = L2W(o, gx, d / 2 + front + 1.3), r2 = L2W(o, gx, d / 2 + 1); f[0] = r2[0]; f[1] = r2[1]; const e = roadNear(q[0], q[1], 90); drives.push({ a: q, b: [e.p[0], e.p[1]], w: 3, s: 'yard', ya: y, yb: e.p.n.y }); drives.push({ a: r2, b: q, w: 2.6, s: 'yard', ya: y, yb: y }); }
    const g = L2W(o, 0, d / 2 + Math.min(front, 4)); if (wd && !hm && p.id !== 'racetrack') { const e = roadNear(g[0], g[1], 90); drives.push({ a: f, b: [e.p[0], e.p[1]], w: wd, s: ['store', 'gasstand', 'garage', 'ja', 'clinic', 'koban', 'station'].includes(p.id) ? 'asphalt' : 'yard', ya: y, yb: e.p.n.y }); }
  }
}
// 競馬場: 入口道路から観客席
drives.push({ a: [347, 178], b: [330, 178], w: 9, s: 'asphalt', ya: RACE_Y, yb: RACE_Y });
drives.push({ a: [330, 178], b: [308, 160], w: 8, s: 'floor', ya: RACE_Y, yb: RACE_Y });
// 建設現場・広場
addPad({ x: -78, z: -330, h: 0 }, 78, 46, 7.6, 16); obb({ x: -78, z: -330, h: 0 }, 78, 46, (q) => { if (!OC[q] || OC[q] === 7) OC[q] = 4; });
addPad({ x: -160, z: 128, h: 0 }, 18, 24, null, 5); obb({ x: -160, z: 128, h: 0 }, 18, 24, (q) => { if (!OC[q] || OC[q] === 7) OC[q] = 4; });
for (const g of ['gomi1', 'gomi2']) { const p = POI[g]; disc(OC, p.x, p.z, 3, 4, false); }
for (const [k, h] of Object.entries(HID)) { const y = k === 'lookout' ? base.at(h.x, h.z) + 1 : k === 'old_bus' ? null : null; if (k === 'lookout') addPad({ ...h }, 14, 12, y, 7); if (k === 'old_bus') addPad({ ...h }, 14, 16, y, 7); disc(OC, h.x, h.z, k === 'waterfall' ? 16 : 11, 4); }

// ---- 民家と店の群れ
const CL = [   // {道路, 点範囲t0-t1, 間隔, 種別, 確率, 側}
  { r: 'home', t: [0.03, 0.97], gap: 4, p: 0.95, kind: 'house' }, { r: 'main', t: [0.40, 0.605], gap: 3, p: 0.95, kind: 'town' }, { r: 'pref', t: [0.375, 0.485], gap: 3, p: 0.92, kind: 'town' }, { r: 'pref', t: [0.485, 0.60], gap: 5, p: 0.9, kind: 'house' },
  { r: 'back', t: [0.05, 0.95], gap: 6, p: 0.85, kind: 'house' }, { r: 'lane_east', t: [0.08, 0.92], gap: 4, p: 0.9, kind: 'house' }, { r: 'gondo', t: [0.05, 0.9], gap: 5, p: 0.8, kind: 'house' },
  { r: 'school', t: [0.38, 0.8], gap: 9, p: 0.7, kind: 'farm' }, { r: 'kiyo', t: [0.1, 0.9], gap: 4, p: 0.9, kind: 'house' }, { r: 'lane_mid', t: [0.1, 0.9], gap: 4, p: 0.9, kind: 'house' }, { r: 'lane_ume', t: [0.2, 0.95], gap: 4, p: 0.9, kind: 'house' },
  { r: 'station_sq', t: [0.1, 0.95], gap: 3, p: 0.95, kind: 'town' }, { r: 'pref', t: [0.62, 0.71], gap: 4, p: 0.9, kind: 'town' }, { r: 'lane_south', t: [0.1, 0.95], gap: 14, p: 0.75, kind: 'farm' }, { r: 'race', t: [0.05, 0.42], gap: 10, p: 0.7, kind: 'farm' },
  { r: 'main', t: [0.18, 0.335], gap: 12, p: 0.7, kind: 'farm' }, { r: 'main', t: [0.63, 0.78], gap: 12, p: 0.7, kind: 'farm' }, { r: 'pref', t: [0.80, 0.90], gap: 16, p: 0.7, kind: 'farm' }, { r: 'lane_north', t: [0.05, 0.3], gap: 12, p: 0.7, kind: 'farm' }, { r: 'shrine', t: [0.1, 0.5], gap: 8, p: 0.7, kind: 'farm' },
];
const rH = rs('houses'); let houses = 0;
for (const c of CL) {
  const r = roads.find((q) => q.id === c.r), n = r.pts.length;
  for (const side of [-1, 1]) for (let i = Math.floor(n * c.t[0]); i < n * c.t[1];) {
    const a = r.pts[i], b = r.pts[Math.min(n - 1, i + 1)], a0 = r.pts[Math.max(0, i - 1)]; let tx = b[0] - a0[0], tz = b[1] - a0[1]; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    if (!rH.chance(c.p)) { i += 5; continue; }
    const nx = -tz * side, nzz = tx * side;   // 道から離れる向き
    let id; const k = rH.next();
    if (c.kind === 'town') id = k < 0.26 ? 'shop_a' : k < 0.5 ? 'shop_b' : k < 0.62 ? 'house_c' : k < 0.84 ? 'house_a' : k < 0.93 ? 'house_b' : 'warehouse'; else id = k < 0.28 ? 'house_a' : k < 0.55 ? 'house_b' : k < 0.77 ? 'house_c' : 'house_d';
    const shop = id.startsWith('shop'), [w, , d] = size(id), sd = shop ? 0.7 : 2.6 + rH.next() * 1.6, fr = shop ? 1.6 : id === 'warehouse' ? 5 : 5.2 + rH.next() * 3.4, bk = shop ? 1.5 : 2.2, pw = w + sd * 2, pd = d + fr + bk;
    let placed = false;
    for (const jit of [0, 1, -1]) {
      const off = r.width / 2 + 1.3 + pd / 2, o = { x: a[0] + nx * off + tx * jit * 2, z: a[1] + nzz * off + tz * jit * 2, h: Math.atan2(-nx, -nzz) };
      if (Math.hypot(o.x, o.z) > 360 || !free(o, pw, pd, 0.3)) continue;
      const m = L2W(o, 0, (bk - fr) / 2), y = a.n.y + 0.15 + (shop ? 0 : 0.1);
      if (Math.abs(base.at(o.x, o.z) - y) > 4.5) continue;
      obb(o, pw, pd, (q) => { OC[q] = 4; }, 0.3); addPad(o, pw, pd, y, 4);
      const po = { x: m[0], z: m[1], h: o.h }; put(id, m[0], m[1], o.h, 1, y, 'h' + houses);
      plots.push({ gx: (hashString('gate' + houses) & 1 ? 1 : -1) * w * 0.175, id: 'h' + houses++, model: id, ...po, w, d, side: sd, front: fr, back: bk, y, kind: shop ? 'shop' : id === 'warehouse' ? 'warehouse' : c.kind === 'farm' ? 'farm' : 'house' }); placed = true;
      i += Math.ceil((pw + c.gap * (0.5 + rH.next())) / 2); break;
    }
    if (!placed) i += 2;
  }
}

// ---- 田畑
const FR = [   // 領域: 中心, 角度, 列×行, 区画寸法, 作物
  { c: [156, 34], a: 0.0, nx: 5, nz: 5, w: 16.5, d: 25, crop: ['rice'], type: 'paddy', step: 0 }, { c: [77, 132], a: 0.05, nx: 3, nz: 4, w: 24, d: 26, crop: ['rice'], type: 'paddy' },
  { c: [-206, 14], a: 0.0, nx: 2, nz: 5, w: 20, d: 25, crop: ['rice'], type: 'paddy' }, { c: [-62, 190], a: 0.08, nx: 5, nz: 4, w: 25, d: 26, crop: ['rice'], type: 'paddy' },
  { c: [-52, -182], a: -0.12, nx: 6, nz: 3, w: 22, d: 17, crop: ['rice'], type: 'paddy' }, { c: [-50, -238], a: -0.12, nx: 5, nz: 3, w: 23, d: 15, crop: ['rice'], type: 'paddy' },
  { c: [-60, -84], a: 0.02, nx: 5, nz: 2, w: 21, d: 26, crop: ['cabbage', 'negi', 'daikon'], type: 'field' }, { c: [118, -188], a: 0.05, nx: 6, nz: 3, w: 22, d: 24, crop: ['tea', 'cabbage', 'daikon', 'negi', 'greenhouse', 'greenhouse', 'soil'], type: 'field' },
  { c: [150, -84], a: 0.0, nx: 4, nz: 1, w: 18, d: 30, crop: ['cabbage', 'daikon', 'greenhouse', 'negi'], type: 'field' }, { c: [290, -40], a: 0.1, nx: 4, nz: 2, w: 24, d: 26, crop: ['tea', 'tea', 'soil', 'cabbage'], type: 'field' },
  { c: [20, 332], a: 0.03, nx: 8, nz: 2, w: 24, d: 26, crop: ['rice'], type: 'paddy' }, { c: [290, 36], a: 0.1, nx: 3, nz: 2, w: 20, d: 20, crop: ['negi', 'daikon', 'soil'], type: 'field' },
  { c: [152, 145], a: 0.05, nx: 2, nz: 3, w: 20, d: 24, crop: ['rice'], type: 'paddy' }, { c: [-205, -100], a: 0.0, nx: 1, nz: 2, w: 18, d: 20, crop: ['cabbage', 'negi'], type: 'field' }, { c: [150, 235], a: 0.04, nx: 4, nz: 2, w: 21, d: 20, crop: ['rice'], type: 'paddy' },
  { c: [-228, 200], a: 0.1, nx: 3, nz: 3, w: 21, d: 24, crop: ['rice'], type: 'paddy' },
];
const fields = [], rF = rs('fields');
for (const F of FR) for (let iz = 0; iz < F.nz; iz++) for (let ix = 0; ix < F.nx; ix++) {
  const crop = F.crop[(rF.int(0, 97)) % F.crop.length]; const cx = (ix - (F.nx - 1) / 2) * F.w, cz = (iz - (F.nz - 1) / 2) * F.d, ca = Math.cos(F.a), sa = Math.sin(F.a);
  const O = { x: F.c[0] + cx * ca + cz * sa, z: F.c[1] - cx * sa + cz * ca, h: F.a }, gap = F.type === 'paddy' ? 1.1 : 1.8;
  for (const q of [[1, 1, 0, 0], [0.62, 1, 0.19, 0], [0.62, 1, -0.19, 0], [1, 0.62, 0, 0.19], [1, 0.62, 0, -0.19], [0.55, 0.55, 0.2, 0.2], [0.55, 0.55, -0.2, 0.2], [0.55, 0.55, 0.2, -0.2], [0.55, 0.55, -0.2, -0.2]]) {
    const w = F.w * q[0] - gap, d = F.d * q[1] - gap, p = L2W(O, q[2] * F.w, q[3] * F.d), o = { x: p[0], z: p[1], h: O.h };
    if (Math.hypot(o.x, o.z) > 372 || !free(o, w, d, 0.4)) continue;
    let s = 0, n = 0, mn = 1e9, mx = -1e9; obb(o, w, d, (_, __, ___, x, z) => { const v = H.at(x, z); s += v; n++; mn = Math.min(mn, v); mx = Math.max(mx, v); }); if (mx - mn > 5) continue;
    const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const e = L2W(o, a * w / 2, b * d / 2); return [R2(e[0]), R2(e[1])]; });
    let lv = s / n; const rn = roadNear(o.x, o.z, 30); if (rn) lv = lerp(lv, rn.p.n.y - 0.35, clamp(1 - rn.d / 30, 0, 0.7)); lv = Math.round(lv / 0.22) * 0.22;
    fields.push({ type: crop === 'greenhouse' ? 'greenhouse' : F.type, crop, poly, level: lv, o, w, d }); obb(o, w, d, (q2) => { OC[q2] = 5; }, 0.2); break;
  }
}

// ---- 余白を田畑で埋める（現実の谷は畦から畦まで耕されている）
for (const d of drives) line(OC, [d.a, d.b], d.w / 2 + 0.7, 7, false);
{ // 任務・遊び・住民が使う地点は踏み固めた空き地として残す
  const keep = (o) => { if (!o || typeof o !== 'object') return; if (typeof o.x === 'number' && typeof o.z === 'number' && Math.abs(o.x) < 480 && Math.abs(o.z) < 480) disc(OC, o.x, o.z, 3, 7, false); if (Array.isArray(o) && o.length === 2 && o.every((v) => typeof v === 'number') && Math.hypot(o[0], o[1]) > 30) disc(OC, o[0], o[1], 3, 7, false); for (const k in o) keep(o[k]); };
  for (const f of ['missions.json', 'activities.json', 'npcs.json', 'shops.json']) { try { keep(J(f)); } catch { /* 未着 */ } }
  disc(OC, pois.spawn.x, pois.spawn.z, 4, 7, false);
}
{ const p = plots.find((q) => q.id === 'ume_house'), q = L2W(p, -(p.w / 2 + 4.4), -0.6), o = { x: q[0], z: q[1], h: p.h }, w = 5.4, d = 8.6; fields.push({ type: 'field', crop: 'daikon', poly: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const e = L2W(o, a * w / 2, b * d / 2); return [R2(e[0]), R2(e[1])]; }), level: p.y, o, w, d }); }   // 婆の家庭菜園
const forestLine = (x, z) => basin(x, z) + nzf.fbm(x / 26, z / 26, 2) * 26, sheds = [];
{ const rS = rs('sheds'); for (const [id, st] of [['farm1', 22], ['farm2', 24], ['west_farm', 26], ['lane_north', 26], ['race', 34], ['lane_south', 26], ['school', 40], ['back', 40], ['shrine', 34]]) { const r = roads.find((q) => q.id === id); for (let i = 8 + rS.int(0, 8); i < r.pts.length - 5; i += st + rS.int(-5, 6)) { const p = r.pts[i], q = r.pts[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), sd = rS.chance(0.5) ? 1 : -1, nx = -(q[1] - p[1]) / l * sd, nzz = (q[0] - p[0]) / l * sd, o = { x: p[0] + nx * (r.width / 2 + 5.6), z: p[1] + nzz * (r.width / 2 + 5.6), h: Math.atan2(-nx, -nzz) }; if (p.n.dr < 30 || !free(o, 9, 7, 0.4)) continue; obb(o, 9, 7, (c) => { OC[c] = 4; }); addPad(o, 7, 5, p.n.y - 0.1, 3); sheds.push(o); } } }
const FB = new Uint8Array(1024 * 1024); for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) { const x = i - 511.5, z = j - 511.5, k = j * 1024 + i; if (OC[k] || Math.hypot(x, z) > 385) { FB[k] = 1; continue; } if (forestLine(x, z) > 312 || nzf.fbm(x / 34 + 50, z / 34, 2) > 0.40 || (dRace(x, z) < 12) || (x > 296 && x < 362 && z > 62 && z < 258) || (Math.abs(x - 218) < 35 && z > -210 && z < -156.5)) FB[k] = 1; }
{ const rA = rs('fill'), hood = (x, z) => plots.some((p) => ['house', 'farm', 'home'].includes(p.kind) && Math.hypot(p.x - x, p.z - z) < 21);
  const ZN = FR.map((f) => ({ x: f.c[0], z: f.c[1], a: f.a })), zone = (x, z) => { let b = 0, bd = 1e9; ZN.forEach((q, i) => { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };
  const PASS = [[15, 15, 27, 26], [10, 11, 20, 24], [6.5, 7, 14, 20], [4, 5, 9, 14]], R = 130;
  ZN.forEach((Z, zi) => { const n = R * 2, B = new Uint8Array(n * n), hh = new Float32Array(n * n), O = { x: Z.x, z: Z.z, h: Z.a };
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const q = L2W(O, u - R + 0.5, v - R + 0.5), c = cell(...q); B[v * n + u] = c < 0 || FB[c] || OC[c] || zone(...q) !== zi ? 1 : 0; hh[v * n + u] = H.at(...q); }
    const okR = (u0, v0, u1, v1, lim) => { let a = 1e9, b = -1e9; for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) { const k = v * n + u; if (B[k]) return false; if (hh[k] < a) a = hh[k]; if (hh[k] > b) b = hh[k]; } return b - a < lim; };
    for (const [w0, d0, w1, d1] of PASS) { const a0 = Math.ceil(w0), b0 = Math.ceil(d0), lim = w0 > 9 ? 1.7 : 1.4; for (let v = 0; v < n - b0; v++) for (let u = 0; u < n - a0; u++) { if (B[v * n + u] || !okR(u, v, u + a0, v + b0, lim)) continue; if (w0 < 6) { const q = L2W(O, u - R + 2, v - R + 2); if (!hood(...q)) continue; } let w = a0, d = b0; const W1 = w1 - rA.int(0, 5), D1 = d1 - rA.int(0, 6); while (d < D1 && v + d + 1 < n && okR(u, v, u + w, v + d + 1, lim)) d++; while (w < W1 && u + w + 1 < n && okR(u, v, u + w + 1, v + d, lim)) w++;
        const fw = w - 0.9, fd = d - 0.9, p = L2W(O, u - R + w / 2, v - R + d / 2), o = { x: p[0], z: p[1], h: Z.a }; for (let b = v; b < v + d; b++) for (let a = u; a < u + w; a++) B[b * n + a] = 1; obb(o, fw, fd, (q) => { OC[q] = 5; }, 0.2);
        let s = 0, m = 0; obb(o, fw, fd, (_, __, ___, x, z) => { s += H.at(x, z); m++; }); let lv = s / m; const rn = roadNear(o.x, o.z, 30); if (rn) lv = lerp(lv, rn.p.n.y - 0.35, clamp(1 - rn.d / 30, 0, 0.7)); lv = Math.round(lv / 0.3) * 0.3;
        const near = hood(o.x, o.z), k = rA.next(), sm = fw * fd < 70, veg = sm ? (near ? k < 0.95 : k < 0.6) : near ? k < 0.34 : k < 0.12, crop = veg ? rA.pick(['cabbage', 'negi', 'daikon', 'daikon', 'cabbage', 'soil']) : 'rice', poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const e = L2W(o, a * fw / 2, b * fd / 2); return [R2(e[0]), R2(e[1])]; });
        fields.push({ type: veg ? 'field' : 'paddy', crop, poly, level: lv, o, w: fw, d: fd }); } } }); }

// ---- 地形の焼き込み: 畑 → 敷地 → 小道 → 道路 → 線路 → 川
const FIX = new Uint8Array(N * N);
const area = (o, w, d, blend, fn) => { const r = Math.hypot(w, d) / 2 + blend + 3; stamp(o.x - r, o.z - r, o.x + r, o.z + r, (x, z, k) => { const px = x - o.x, pz = z - o.z, s = Math.sin(o.h), c = Math.cos(o.h), lx = Math.max(0, Math.abs(px * c - pz * s) - w / 2), lz = Math.max(0, Math.abs(px * s + pz * c) - d / 2); fn(k, Math.hypot(lx, lz)); }); };
{ // 重なる畑は最寄りの面が勝つ
  const best = new Float32Array(N * N).fill(1e9), val = new Float32Array(N * N);
  for (const f of fields) area(f.o, f.w, f.d, 7, (k, d) => { if (d < best[k]) { best[k] = d; val[k] = f.level - (f.type === 'paddy' ? 0.12 : 0); } });
  // 段差のある隣同士は低い側を優先し、下の田に上の土手が食い込まないようにする
  const lo = new Float32Array(N * N).fill(1e9); for (const f of fields) area(f.o, f.w, f.d, 2, (k, d) => { if (d < 1.9) lo[k] = Math.min(lo[k], f.level - (f.type === 'paddy' ? 0.12 : 0)); }); for (let k = 0; k < N * N; k++) if (lo[k] < 1e8) val[k] = Math.min(val[k], lo[k]);
  for (let k = 0; k < N * N; k++) if (best[k] < 7) { H.h[k] = lerp(val[k], H.h[k], smooth(0.9, 7, best[k])); if (best[k] < 0.9) FIX[k] = 1; }
}
for (const p of pads) if (p.y == null) p.y = H.at(p.x, p.z);
{ const best = new Float32Array(N * N).fill(1e9), val = new Float32Array(N * N), bl = new Float32Array(N * N);
  for (const p of pads) area(p, p.w, p.d, p.blend, (k, d) => { if (d < p.blend + 1.6 && d < best[k]) { best[k] = d; val[k] = p.y; bl[k] = p.blend; } });
  for (let k = 0; k < N * N; k++) if (best[k] < 1e8 && !(FIX[k] && best[k] > 1.5)) { H.h[k] = lerp(val[k], H.h[k], smooth(1.5, 1.6 + bl[k], best[k])); if (best[k] < 1.5) FIX[k] = 1; } }
const lineBlend = (list) => { // list: {pts:[x,z,y], hw, blend, skip}
  const best = new Float32Array(N * N).fill(1e9), val = new Float32Array(N * N), wd = new Float32Array(N * N), W = new Float32Array(N * N);
  for (const L of list) for (let i = 0; i < L.pts.length - 1; i++) {
    const a = L.pts[i], b = L.pts[i + 1]; if (L.skip?.[i]) continue; const m = L.hw + L.blend + 2, dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-6;
    stamp(Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, (x, z, k) => {
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), d = Math.max(0, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) - L.hw), y = lerp(a[2], b[2], t);
      if (d < 3) { const w = 1 / (0.05 + d) ** 2; W[k] += w; wd[k] += w * y; } if (d < best[k]) { best[k] = d; val[k] = y; }
    });
  }
  const B = list[0]?.blend ?? 5; for (let k = 0; k < N * N; k++) if (best[k] < B + 1) { const y = W[k] > 0 && best[k] < 3 ? lerp(wd[k] / W[k], val[k], smooth(1.5, 3, best[k])) : val[k]; H.h[k] = lerp(y, H.h[k], smooth(FIX[k] ? 0.4 : 1.6, FIX[k] ? 2.4 : 1.6 + B * clamp(Math.abs(y - H.h[k]) * 0.35, 0.5, 1), best[k])); }
};
lineBlend(PATHS.map((p) => { const ys = p.pl.map((q) => H.at(q[0], q[1])); for (let it = 0; it < 60; it++) for (let i = 1; i < ys.length - 1; i++) ys[i] = (ys[i - 1] + ys[i + 1] + ys[i] * 2) / 4; return { hw: p.w / 2, blend: 5, pts: p.pl.map((q, i) => [q[0], q[1], ys[i]]) }; }));
lineBlend(drives.map((d) => ({ hw: d.w / 2, blend: 3, pts: [[d.a[0], d.a[1], d.ya], [(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2, (d.ya + d.yb) / 2], [d.b[0], d.b[1], d.yb]] })));
lineBlend(roads.map((r) => ({ hw: r.width / 2 + 0.9, blend: 16, pts: r.pts.map((p) => [p[0], p[1], p.n.y - 0.03]), skip: r.pts.map((p) => p.n.bridge || p.out) })));
{ const q = rail.map((p) => [p[0], p[1], railY - 0.25]); lineBlend([{ hw: 2.6, blend: 14, pts: q, skip: rail.map((p) => riverD(p[0], p[1]) < RW / 2 + 5 || Math.abs(p[0]) > 474) }]); }
for (let k = 0; k < N * N; k++) { const d = DR[k]; if (d < 26) { const bed = RL - 1.5 - 0.5 * (1 - smooth(0, 5, d)), y = d < RW / 2 - 1 ? bed : lerp(bed, Math.max(H.h[k], 0.6), smooth(RW / 2 - 1.5, RW / 2 + 6.5, d)); H.h[k] = d < RW / 2 + 6.5 ? Math.min(H.h[k], y) : H.h[k]; } }
// 滝: 崖と滝つぼ
{ const f = HID.waterfall, s = Math.sin(f.h), c = Math.cos(f.h), y0 = H.at(f.x + s * 9, f.z + c * 9); f.y = y0;
  stamp(f.x - 40, f.z - 40, f.x + 40, f.z + 40, (x, z, k) => { const px = x - f.x, pz = z - f.z, lx = px * c - pz * s, lz = px * s + pz * c, r = Math.hypot(lx, lz); const cliff = y0 + 13 + 1.5 * nz2(x / 6, z / 6) - Math.abs(lx) * 0.12; const side = smooth(26, 13, Math.abs(lx)); if (lz < -2) H.h[k] = lerp(H.h[k], Math.max(cliff - lz * 0.18, H.h[k]), side * smooth(-2, -5, lz) * smooth(-38, -24, lz)); else H.h[k] = lerp(H.h[k], y0, smooth(16, 8, r)); const p = Math.hypot(lx / 7, (lz - 3) / 5.5); if (p < 1.25 && lz > -3) H.h[k] = Math.min(H.h[k], y0 - 1.3 * smooth(1.25, 0.6, p)); }); }
{ const f = HID.cave, s = Math.sin(f.h), c = Math.cos(f.h), y0 = H.at(f.x + s * 6, f.z + c * 6); f.y = y0; stamp(f.x - 30, f.z - 30, f.x + 30, f.z + 30, (x, z, k) => { const px = x - f.x, pz = z - f.z, lx = px * c - pz * s, lz = px * s + pz * c; if (Math.abs(lx) < 6 && lz > -13 && lz < 6) H.h[k] = lerp(y0, H.h[k], smooth(3.6, 6, Math.abs(lx))); }); }
const portals = []; // トンネル坑口（世界の端）
const portal = (x, z, dx, dz, y, w, kind) => { portals.push({ x: R2(x), y: R2(y), z: R2(z), heading: R3(Math.atan2(-dx, -dz)), width: w, kind }); stamp(x - 34, z - 34, x + 34, z + 34, (px, pz, k) => { const f = (px - x) * dx + (pz - z) * dz, s = Math.abs(-(px - x) * dz + (pz - z) * dx); if (f > 1.5) H.h[k] = Math.max(H.h[k], y + 9.5 * smooth(1.2, 4.5, f) - Math.max(0, s - 9) * 0.35 + f * 0.3); else if (f > -26 && s > w / 2 + 2) H.h[k] = Math.max(H.h[k], y + smooth(w / 2 + 2, w / 2 + 12, s) * 9 * smooth(-26, 0, f)); }); };
for (const r of roads) for (const [i, d] of [[0, 1], [r.pts.length - 1, -1]]) if (r.pts[i].out) { let j = i; while (r.pts[j].out) j += d; const a = r.pts[j], b = r.pts[j - d], l = Math.hypot(b[0] - a[0], b[1] - a[1]); portal(a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, a.n.y, r.width + 2.4, 'road'); }
for (const s of [-1, 1]) { let j = s < 0 ? 0 : rail.length - 1; while (Math.abs(rail[j][0]) > 474) j -= s; const a = rail[j], b = rail[j + s], l = Math.hypot(b[0] - a[0], b[1] - a[1]); portal(a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, railY, 5.2, 'rail'); }
let mn = 1e9, mx = -1e9; for (const v of H.h) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
const u16 = new Uint16Array(N * N); for (let k = 0; k < N * N; k++) u16[k] = Math.min(65528, Math.round((H.h[k] - mn) / (mx - mn) * 65535 / 8) * 8);   // 約1.4cm刻み（圧縮のため）
const G = HeightGrid.fromU16(u16, mn, mx), gy = (x, z) => G.at(x, z);

// ---- 地表の種類
{ const nr = {}; for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) {
    const x = i - 511.5, z = j - 511.5, R = basin(x, z); nr.x = 0; G.normal(x, z, nr, 1.5); let s = SURF.grass;
    if (R + nzf.fbm(x / 26, z / 26, 2) * 26 > 322) s = SURF.forest; if (nr.y < 0.64) s = SURF.rock; SF[j * 1024 + i] = s; } }
const LAND = (x, z) => SF[cell(x, z)] ?? 0;
obb({ x: -78, z: -330, h: 0 }, 80, 48, (q) => { SF[q] = SURF.mud; }); obb({ x: 276, z: 158, h: 0 }, 130, 196, (q) => { SF[q] = SURF.grass; });
for (let z = 60; z < 270; z++) for (let x = 205; x < 320; x++) if (Math.abs(dRace(x + 0.5, z + 0.5)) < race.width / 2) SF[cell(x + 0.5, z + 0.5)] = SURF.track;
for (const p of plots) { const c = L2W(p, 0, (p.front - p.back) / 2), w = p.w + p.side * 2, d = p.d + p.front + p.back; const s = ['store', 'gas', 'garage', 'market', 'clinic', 'koban', 'station'].includes(p.kind) ? SURF.asphalt : ['shop'].includes(p.kind) ? SURF.concrete : p.kind === 'villa' ? SURF.grass : p.kind === 'shrine' ? SURF.gravel : p.kind === 'racetrack' ? SURF.concrete : SURF.yard;
  const yk = p.kind === 'house' || p.kind === 'farm' || p.kind === 'home' ? hashString('yk' + p.id) % 10 : 9, drv = p.gx ?? 0; obb({ ...p, x: c[0], z: c[1] }, w, d, (q, lx, lz, x, z) => { if (OC[q] === 1) return; let v = s; if (s === SURF.yard && yk < 4) v = SURF.gravel; if (s === SURF.yard && yk < 9 && Math.abs(lx - drv) < 1.7 && lz > p.back / 2 + p.d / 2 - p.front / 2) { SF[q] = yk % 2 ? SURF.concrete : SURF.gravel; return; } if (s === SURF.yard && p.kind !== 'school') { const g = nz2(x / 3.1, z / 3.1) + (Math.min(w / 2 - Math.abs(lx), d / 2 - Math.abs(lz)) < 1.4 ? 0.55 : 0); if (g > (p.id === 'ume_house' ? 0.12 : 0.35)) v = yk < 4 && g < 0.5 ? SURF.yard : SURF.grass; } SF[q] = v; }); }
obb({ x: -160, z: 128, h: 0 }, 16, 22, (q) => { SF[q] = SURF.yard; });
for (const o of sheds) obb(o, 9, 7, (q, lx, lz) => { SF[q] = Math.abs(lx) < 3.6 + nz2(o.x + lx, lz) && Math.abs(lz) < 3.2 ? SURF.yard : SURF.grass; });
{ const c = POI.villa; obb({ x: c.x, z: c.z + 17, h: 0 }, 60, 22, (q, lx, lz) => { const r = Math.hypot(lx, lz + 1); if ((r > 3.6 && r < 8.2) || (Math.abs(lx + 2.5) < 2.8 && lz > 5)) SF[q] = SURF.gravel; if (lx > 2 && lx < 17 && lz < -3 && lz > -8.6) SF[q] = SURF.gravel; }); }
for (const f of fields) obb(f.o, f.w, f.d, (q) => { SF[q] = f.type === 'paddy' ? SURF.paddy : SURF.field; });
for (const p of PATHS) line(SF, p.pl, p.w / 2, SURF[p.s]); for (const d of drives) line(SF, [d.a, d.b], d.w / 2, SURF[d.s === 'yard' ? 'yard' : d.s]);
for (const r of roads) { r.pts.forEach((p, i) => { if (!p.n.bridge && !p.out && i) line(SF, [r.pts[i - 1], p], r.width / 2 + 0.5, r.surface === 'asphalt' ? SURF.asphalt : r.surface === 'concrete' ? SURF.concrete : SURF[r.surface]); }); }
line(SF, rail, 2.4, SURF.ballast);
for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) { const x = i - 511.5, z = j - 511.5, d = DR[clamp(Math.round((z + 512) / 2), 0, 512) * N + clamp(Math.round((x + 512) / 2), 0, 512)]; const y = gy(x, z); if (d < RW / 2 + 4 && y < RL + 0.5) SF[j * 1024 + i] = y < RL ? SURF.water : SURF.gravel; }

// ---- 庭の小物
const rY = rs('yard'), blocked = new Uint8Array(1024 * 1024); const near = (x, z, r) => { let b = false; for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) { const c = cell(x + i, z + j); if (c < 0 || OC[c] === 1 || OC[c] === 3) b = true; } return b; };
const prop = (p, id, lx, lz, dh = 0, s = 1) => { const [x, z] = L2W(p, lx, lz); if (OC[cell(x, z)] === 1) return false; put(id, x, z, p.h + dh, s); return true; };
const wallRun = (p, a, b, id, len) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.floor(L / len + 0.02); if (n < 1) return; const ux = dx / L, uz = dz / L, off = (L - n * len) / 2, h = Math.atan2(-uz, ux); for (let i = 0; i < n; i++) { const t = off + (i + 0.5) * len; prop(p, id, a[0] + ux * t, a[1] + uz * t, h); } };
const parking = [], npcSpots = [], loot = [];
const spot = (kind, x, z, heading, extra) => npcSpots.push({ x: R1(x), z: R1(z), heading: R2(heading), kind, ...extra });
for (const p of plots) {
  const W = p.w / 2 + p.side, F = p.d / 2 + p.front, B = -(p.d / 2 + p.back), hw = p.w / 2, hd = p.d / 2;
  const f1 = L2W(p, 0, hd + 1.6);
  if (['home', 'house', 'farm'].includes(p.kind)) {
    const t = rY.next(), wall = p.id === 'ume_house' ? 'hedge' : t < 0.5 ? 'blockwall' : 'hedge', gate = Math.sign(p.gx) || 1, gx = p.gx ?? hw * 0.35, i = 0.35; void i;
    p.wall = wall; p.gate = gx;
    wallRun(p, [-W + 0.2, F - 0.25], [gx - 2.1, F - 0.25], wall, 2); wallRun(p, [gx + 2.1, F - 0.25], [W - 0.2, F - 0.25], wall, 2);
    wallRun(p, [-W + 0.2, B + 0.3], [-W + 0.2, F - 0.4], wall, 2); wallRun(p, [W - 0.2, B + 0.3], [W - 0.2, F - 0.4], wall, 2); if (rY.chance(0.6)) wallRun(p, [-W + 0.3, B + 0.2], [W - 0.3, B + 0.2], rY.chance(0.6) ? 'hedge' : wall, 2);
    const s = -gate;   // 門と反対側が庭
    if (p.front > 5) { prop(p, 'bamboo_pole', s * (hw * 0.55), hd + 2.6, 0); if (rY.chance(0.75)) prop(p, 'laundry', s * (hw * 0.55), hd + 2.6, 0); }
    if (rY.chance(0.7)) prop(p, rY.chance(0.65) ? 'persimmon' : 'matsu', s * (W - 1.7), F - 2.0, rY.range(0, 6), rY.range(0.85, 1.1));
    if (p.side > 2.4 && rY.chance(0.8)) prop(p, 'lpgas', -s * (hw + 0.45), rY.range(-hd * 0.6, hd * 0.2), -s * Math.PI / 2);
    for (let k = 0, n = rY.int(2, 5); k < n; k++) prop(p, 'planter', gx + (k - n / 2) * 0.9 + (k >= n / 2 ? 1.4 : -0.6), hd + 0.7, rY.sym(0.1));
    if (rY.chance(0.5)) for (let k = 0; k < 3; k++) prop(p, 'bonsai', s * (hw * 0.85) + k * 0.55, hd + 0.75, rY.range(0, 6));
    if (rY.chance(0.55)) prop(p, 'bucket', gx + 1.8, hd + 1.0, rY.range(0, 6)); if (rY.chance(0.35)) prop(p, 'crate', -s * (hw - 0.6), hd + 0.8, rY.sym(0.3)); if (rY.chance(0.3)) prop(p, 'lantern', s * (hw * 0.2), F - 1.6, 0);
    if (rY.chance(0.5)) prop(p, 'bush', s * (W - 1.2), hd + 1.6, rY.range(0, 6), rY.range(0.7, 1.1)); if (rY.chance(0.4)) prop(p, 'tire', gate * (W - 0.9), -hd + 0.6, 0);
    if (rY.chance(p.kind === 'farm' ? 0.85 : 0.4) && p.side > 2.6) { const [sw, , sdp] = size('shed'); if (sw < p.side * 2) { const q = [gate * (W - sw / 2 - 0.5), B + sdp / 2 + 0.6]; if (Math.abs(q[0]) - sw / 2 > hw + 0.2) prop(p, 'shed', q[0], q[1], 0); } }
    if (rY.chance(0.6) || p.poi) { const c = L2W(p, gx, F - 3.2); parking.push({ x: R1(c[0]), z: R1(c[1]), heading: R2(p.h), types: p.id === 'ume_house' ? ['seniorcar'] : rY.pick([['keitora'], ['keivan'], ['sedan'], ['keitora', 'scooter'], ['bicycle'], ['scooter']]), owner: p.id }); }
    spot('home', ...f1, p.h, { plot: p.id }); if (rY.chance(0.5)) { const c = L2W(p, s * (hw * 0.6), hd + 3.4); spot(rY.pick(['garden', 'laundry', 'sit', 'taiso']), c[0], c[1], p.h + Math.PI, { plot: p.id }); }
  }
  if (p.kind === 'shop') { if (rY.chance(0.55)) prop(p, 'jihanki', hw - 0.9, hd + 0.55, 0); if (rY.chance(0.5)) prop(p, 'planter', -hw + 0.8, hd + 0.6, 0); if (rY.chance(0.3)) prop(p, 'signboard', -hw + 1.8, hd + 0.9, 0.2); spot('shopfront', ...f1, p.h, { plot: p.id }); }
  if (p.kind === 'warehouse') { for (let k = 0; k < 4; k++) prop(p, rY.pick(['drum', 'crate', 'tire', 'melon_box']), -hw + 1 + k * 0.9, hd + 0.8, rY.range(0, 3)); parking.push({ x: R1(f1[0]), z: R1(f1[1]), heading: R2(p.h), types: ['tractor', 'keitora'] }); }
}
// 拠点ごとの演出
const P = Object.fromEntries(plots.map((p) => [p.id, p])), at = (pid, id, lx, lz, dh = 0, s = 1) => prop(P[pid], id, lx, lz, dh, s);
const park = (pid, lx, lz, dh, types) => { const c = L2W(P[pid], lx, lz); parking.push({ x: R1(c[0]), z: R1(c[1]), heading: R2(P[pid].h + dh), types, owner: pid }); };
const nspot = (pid, kind, lx, lz, dh = 0) => { const c = L2W(P[pid], lx, lz); spot(kind, c[0], c[1], P[pid].h + dh, { plot: pid }); };
const e = (pid) => ({ w: P[pid].w / 2, d: P[pid].d / 2 });
{ const a = e('store'); at('store', 'jihanki', a.w + 0.9, a.d - 0.4); at('store', 'jihanki', a.w + 2.0, a.d - 0.4); at('store', 'post', -a.w - 0.8, a.d + 0.4); at('store', 'bench', -a.w * 0.5, a.d + 0.8); at('store', 'melon_box', a.w * 0.6, a.d + 0.7, 0.2); at('store', 'melon_box', a.w * 0.6 + 0.8, a.d + 0.7, -0.1); park('store', -a.w - 2.6, a.d + 1.5, 0, ['keivan', 'sedan']); park('store', a.w + 3.4, a.d + 2, 0, ['bicycle', 'scooter']); nspot('store', 'shopkeeper', 0, -a.d * 0.4); nspot('store', 'chat', 1.5, a.d + 2.2); nspot('store', 'chat', 2.7, a.d + 2.4, Math.PI); }
{ const a = e('koban'); at('koban', 'signboard', -a.w - 0.8, a.d + 0.6); at('koban', 'cone', a.w + 0.6, a.d + 0.8); park('koban', a.w + 1.9, a.d * 0.3, 0, ['patrol']); nspot('koban', 'police', 0, a.d + 1.4); }
{ const a = e('ja'); for (let i = 0; i < 6; i++) at('ja', i % 2 ? 'crate' : 'melon_box', -a.w + 1.2 + i * 1.1, a.d + 0.9, 0.1 * (i % 3)); at('ja', 'signboard', a.w + 1.2, a.d + 3.4); at('ja', 'jihanki', -a.w - 0.9, a.d - 0.5); park('ja', a.w + 3, a.d + 3, 0, ['keitora']); park('ja', -a.w - 3.2, a.d + 3, 0, ['keitora', 'keivan']); nspot('ja', 'vendor', -2, 0); nspot('ja', 'chat', 3, a.d + 2.4, Math.PI); }
{ const a = e('clinic'); at('clinic', 'bench', -a.w * 0.6, a.d + 0.8); at('clinic', 'bench', a.w * 0.7, a.d + 0.8); at('clinic', 'planter', 1.6, a.d + 0.7); park('clinic', a.w + 2.6, a.d + 1, 0, ['sedan']); park('clinic', -a.w - 2.4, a.d + 1, 0, ['seniorcar']); nspot('clinic', 'sit', -a.w * 0.6, a.d + 1.0); }
{ const a = e('garage'); for (let i = 0; i < 5; i++) at('garage', 'tire', -a.w - 1.4 + (i % 2) * 0.8, a.d - 1 - Math.floor(i / 2) * 0.9); at('garage', 'drum', a.w + 0.8, a.d - 0.6); at('garage', 'drum', a.w + 1.5, a.d - 0.9); park('garage', a.w + 3.4, a.d + 2.4, 0.2, ['scooter']); park('garage', -a.w - 3.6, a.d + 2.6, 0, ['keivan']); nspot('garage', 'work', 1.5, a.d + 1.4); }
{ const a = e('gasstand'); at('gasstand', 'signboard', a.w + 2, a.d + 5); at('gasstand', 'drum', -a.w - 0.6, -a.d + 1); park('gasstand', -a.w - 2.8, a.d + 1, 0, ['keitora']); nspot('gasstand', 'work', -2.4, a.d + 1); }
{ const a = e('station'); at('station', 'busstop', -a.w - 3, a.d + 4.2); at('station', 'bench', -a.w - 5, a.d + 3.6); at('station', 'jihanki', a.w + 1, a.d - 0.6); at('station', 'post', a.w + 2.4, a.d - 0.2); at('station', 'sakura', a.w + 8, a.d + 1, 1, 1.05); at('station', 'planter', -1.8, a.d + 0.8); at('station', 'planter', 1.8, a.d + 0.8); park('station', a.w + 5, a.d + 4, 0, ['sedan']); park('station', -a.w - 9, a.d + 1.5, 0, ['bicycle']); nspot('station', 'sit', -a.w - 5, a.d + 3.7); nspot('station', 'wait', 2, a.d + 2); }
{ const a = e('bathhouse'); at('bathhouse', 'bench', -a.w * 0.5, a.d + 0.8); at('bathhouse', 'lantern', a.w * 0.7, a.d + 2); at('bathhouse', 'jihanki', a.w - 0.8, a.d + 0.5); nspot('bathhouse', 'chat', 1.4, a.d + 2.2); park('bathhouse', a.w + 2.4, a.d + 3, 0, ['bicycle', 'scooter']); }
{ const a = e('pawn'); at('pawn', 'signboard', -a.w + 0.4, a.d + 0.7); at('pawn', 'bonsai', a.w - 0.7, a.d + 0.5); }
{ const a = e('ume_house'); at('ume_house', 'mujin', 7.2, a.d + 11.6); at('ume_house', 'tea_set', 2, a.d + 1.6); at('ume_house', 'haystack', a.w + 3.2, 1); at('ume_house', 'haystack', a.w + 3.4, 3.2, 1); at('ume_house', 'flower_b', 4.4, a.d + 3); at('ume_house', 'flower_b', 5, a.d + 3.3, 2); at('ume_house', 'planter', 6.2, a.d + 0.8); at('ume_house', 'rock_a', a.w + 5.4, a.d + 7.4, 1, 0.6); at('ume_house', 'bush', a.w + 6, a.d + 6, 1, 0.8); }
{ const a = e('villa'), F = a.d + 19.2, X = a.w + 20, B = -a.d - 10, w = (pts, k) => walls.push({ kind: k, h: 1.7, pts: pts.map(([x, z]) => { const q = L2W(P.villa, x, z); return [R2(q[0]), R2(q[1])]; }) });
  w([[-6.2, F], [-X, F], [-X, B]], 'plaster'); w([[1.2, F], [X, F], [X, B]], 'plaster'); w([[-X, B], [X, B]], 'plaster');
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) at('villa', i % 3 ? 'matsu' : 'broadleaf_b', s * (a.w + 7 + (i % 2) * 8), -a.d + 1 + i * 5.6, i * 1.3, 0.75 + (i % 3) * 0.1); at('villa', 'lantern', s * 4.4 - 2.5, F - 2.2); at('villa', 'lantern', s * 9.6, a.d + 9); for (let i = 0; i < 6; i++) at('villa', 'hedge', s * (5.6 + i * 1.62) - 2.5, F - 1.1, 0); for (let i = 0; i < 4; i++) at('villa', 'planter', s * (2.2 + i * 0.9), a.d + 0.8); for (let i = 0; i < 5; i++) at('villa', 'bush', s * (12 + i * 2.6), F - 2.2 - (i % 2), i, 0.8 + (i % 3) * 0.15); for (let i = 0; i < 6; i++) at('villa', 'flower_b', s * (9.8 + (i % 3) * 0.7), a.d + 4 + i, i); }
  at('villa', 'matsu', 0, a.d + 9, 0.7, 0.62); at('villa', 'rock_b', 1.5, a.d + 10.2, 2, 0.6); at('villa', 'rock_a', -1.6, a.d + 9.6, 1, 0.7); at('villa', 'bush', -0.8, a.d + 11, 1, 0.7); at('villa', 'rock_a', -15, a.d + 7, 1, 0.9); at('villa', 'rock_b', -17, a.d + 8.4, 2, 0.8); at('villa', 'lantern', -13.4, a.d + 8.6);
  park('villa', 9, a.d + 3.4, 1.57, ['sports']); park('villa', 14.5, a.d + 3.4, 1.57, ['sedan']); nspot('villa', 'guard', -7, F - 3.4); nspot('villa', 'guard', 2, F - 3.4); }
{ const a = e('school'); for (let i = 0; i < 6; i++) at('school', 'sakura', -a.w - 4 + i * 8.6, a.d + 30, i, 0.95 + (i % 3) * 0.08); at('school', 'yagura', 0, a.d + 17); for (let i = 0; i < 8; i++) { const t = i / 8 * 6.283; at('school', 'chochin', Math.sin(t) * 9, a.d + 17 + Math.cos(t) * 9, t); } for (const s of [-1, 1]) { at('school', 'stall', s * 11, a.d + 12, -s * 1.2); at('school', 'stall', s * 12, a.d + 18, -s * 1.57); } at('school', 'taiko', 2, a.d + 12); at('school', 'bench', -6, a.d + 2); nspot('school', 'dance', 4, a.d + 21, 1); nspot('school', 'dance', -4, a.d + 21, -1); nspot('school', 'dance', 5, a.d + 13, 2); }
{ const a = e('shrine'); at('shrine', 'saisen', 0, a.d + 0.9); at('shrine', 'lantern', -3, a.d + 5); at('shrine', 'lantern', 3, a.d + 5); at('shrine', 'lantern', -3, a.d + 7.5); at('shrine', 'lantern', 3, a.d + 7.5); at('shrine', 'bell', a.w + 5, 1, 0); at('shrine', 'jizo', -a.w - 4, 4, 1.2); at('shrine', 'jizo', -a.w - 4.1, 5, 1.2); at('shrine', 'jizo', -a.w - 4.2, 6, 1.2); at('shrine', 'bench', a.w + 5, 6, -1.5); nspot('shrine', 'pray', 0, a.d + 2.6, Math.PI); nspot('shrine', 'sweep', 4, a.d + 6); }
{ const a = e('racetrack'); at('racetrack', 'stall', a.w + 4, a.d + 1, 0); at('racetrack', 'stall', a.w + 8, a.d + 1, 0); at('racetrack', 'jihanki', -a.w - 1, a.d - 0.4); at('racetrack', 'signboard', a.w + 2, a.d + 3); for (let i = 0; i < 10; i++) nspot('racetrack', 'spectator', -a.w + 3 + i * (P.racetrack.w - 6) / 9, a.d + 2.4 + (i % 3) * 0.8); for (let i = 0; i < 4; i++) park('racetrack', -a.w - 6 - i * 0, -a.d - 5 - i * 3.4, Math.PI / 2, ['sedan', 'keitora', 'keivan']); nspot('racetrack', 'bookie', a.w + 1, a.d + 2); }
{ const rI = rs('infield'); for (let i = 0; i < 26; i++) { const a = rI.range(0, 6.283), r = Math.sqrt(rI.next()) * 23, x = race.cx + Math.cos(a) * r, z = race.cz + Math.sin(a) * r * 2.6; put(rI.pick(['bush', 'bush', 'susuki', 'flower_b', 'rock_a']), x, z, a, rI.range(0.7, 1.3)); } for (const [x, z] of [[-9, -34], [7, 30], [-4, 52]]) put('broadleaf_b', race.cx + x, race.cz + z, x, 0.8); }
// ゲートボール場
for (const [i, g] of [[-4, -5], [4, 0], [-4, 5]].entries()) put('goal_gate', -160 + g[0], 128 + g[1], i); put('bench', -168, 124, 1.57); put('bench', -168, 130, 1.57); spot('gateball', -157, 126, 0.4); spot('gateball', -162, 131, 2); spot('sit', -167.6, 124, 1.57);
// ゴミ集積所
for (const g of ['gomi1', 'gomi2']) { const p = POI[g]; put('gomi_net', p.x, p.z, p.heading); for (let i = 0; i < 3; i++) put('gomi_bag', p.x - 0.8 + i * 0.7, p.z + 0.9, i); spot('gomi', p.x + 1.5, p.z + 1.6, Math.PI); }
// 建設現場
{ const c = { x: -78, z: -330, h: 1.57 }; for (let i = 0; i < 12; i++) put('barricade', -42 + (i % 2) * 0.2, -350 + i * 3.4, 1.57); inst.barricade = inst.barricade.filter((b) => Math.abs(b.z + 334) > 4.5); for (let i = 0; i < 8; i++) put('cone', -48, -346 + i * 3.2, 0); for (let i = 0; i < 7; i++) put('drum', -100 + (i % 4) * 1.1, -346 + Math.floor(i / 4) * 1.1, i); put('shed', -98, -318, 1.57); put('warehouse', -98, -334, 1.57); for (let i = 0; i < 10; i++) put('crate', -88 + (i % 5) * 1.2, -314 + Math.floor(i / 5) * 1.3, i); put('signboard', -40, -341, 1.57); parking.push({ x: -70, z: -338, heading: 1.2, types: ['bulldozer'], owner: 'construction' }, { x: -60, z: -318, heading: 1.57, types: ['keitora'], owner: 'construction' }); for (let i = 0; i < 5; i++) spot('worker', -86 + i * 7, -326 - (i % 3) * 6, i); void c; }
// 隠れた場所
{ const b = HID.old_bus; put('bus', b.x, b.z, b.h, 1, null, 'wreck'); for (let i = 0; i < 9; i++) { const t = i * 0.7; put(i % 3 ? 'susuki' : 'bush', b.x + Math.sin(t) * (3.6 + i % 2), b.z + Math.cos(t) * (5.5 + i % 3), t); } const l = HID.lookout; put('bench', l.x + 2, l.z + 1, l.h); put('bench', l.x - 2, l.z + 1.5, l.h); put('jihanki', l.x + 5, l.z - 2, l.h); for (let i = 0; i < 6; i++) { const q = L2W(l, -5 + i * 2, 5.2); put('fence', q[0], q[1], l.h); } const c = HID.cave; for (const [i, q] of [[-2.2, -9], [2.2, -9.5], [0, -11]].entries()) { const w = L2W(c, q[0], q[1]); put(['goldbar', 'safe', 'jizo'][i], w[0], w[1], c.h + 0.1); } loot.push({ kind: 'secret', id: 'cave', x: c.x, z: c.z }, { kind: 'secret', id: 'waterfall', x: HID.waterfall.x + 6, z: HID.waterfall.z + 6 }, { kind: 'secret', id: 'old_bus', x: b.x + 4, z: b.z }, { kind: 'secret', id: 'lookout', x: l.x, z: l.z }); }

{ const rS = rs('shed2'); for (const o of sheds) { put('shed', ...L2W(o, 1.4, -1), o.h); const q = (id, x, z, h = 0) => put(id, ...L2W(o, x, z), o.h + h); if (rS.chance(0.5)) q('haystack', -2.6, -1.4); else { q('drum', -1.8, -1.6); q('crate', -1.7, 0.2, 0.3); } if (rS.chance(0.5)) q('tire', -3.4, 1.2); if (rS.chance(0.6)) q('bucket', -0.9, 1.3); if (rS.chance(0.6)) q('susuki', 3.6, -2.6); if (rS.chance(0.5)) q('bush', -3.8, -2.7); if (rS.chance(0.6)) { const c = L2W(o, -1.6, 2); parking.push({ x: R1(c[0]), z: R1(c[1]), heading: R2(o.h + 1.57), types: ['keitora', 'tractor'] }); } const c = L2W(o, 0.5, 2.6); spot('farm', c[0], c[1], o.h + Math.PI, { crop: 'rice' }); } }

// ---- 道路沿い: 電柱・ガードレール・ミラー・標識・側溝・自販機・地蔵
const poles = [], rP = rs('road'), nrm = (r, i) => { const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const okPole = (x, z) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = cell(x + i * 0.5, z + j * 0.5); if (c < 0 || OC[c] === 3 || OC[c] === 2 || OC[c] === 6) return false; } for (const r of roads) if (nearestOnLine(r.pts, x, z).d < r.width / 2 + 0.3) return false; for (const p of plots) { const s = Math.sin(p.h), c = Math.cos(p.h), dx = x - p.x, dz = z - p.z; if (Math.abs(dx * c - dz * s) < p.w / 2 + 0.6 && Math.abs(dx * s + dz * c) < p.d / 2 + 0.6) return false; } return true; };
for (const [id, side, step] of [['pref', 1, 15], ['main', -1, 15], ['home', 1, 13], ['school', 1, 15], ['back', 1, 14], ['gondo', -1, 14], ['kiyo', 1, 13], ['lane_east', 1, 14], ['race', 1, 16], ['villa', 1, 15], ['station_sq', -1, 14], ['lane_south', 1, 16], ['race_in', 1, 16]]) {
  const r = roads.find((q) => q.id === id), ln = [];
  for (let i = 5; i < r.pts.length - 2; i += step) { let done = false; for (const k of [0, 1, -1, 2, -2, 3, -3]) { const j = i + k, p = r.pts[j]; if (!p || Math.hypot(p[0], p[1]) > 470) continue; const t = nrm(r, j), o = r.width / 2 + 0.62, x = p[0] - t[1] * side * o, z = p[1] + t[0] * side * o; if (p.n.bridge || !okPole(x, z)) continue; ln.push([R2(x), R2(gy(x, z)), R2(z), R2(Math.atan2(t[0], t[1]))]); done = true; break; } if (!done && ln.length) { /* 飛ばす */ } }
  if (ln.length > 1) poles.push({ road: id, pts: ln });
}
for (const l of poles) for (const p of l.pts) put('denchu', p[0], p[2], p[3]);
const drops = []; for (const p of plots) { if (p.kind === 'shrine') continue; let b = null, bd = 34; for (const l of poles) for (const q of l.pts) { const d = Math.hypot(q[0] - p.x, q[2] - p.z); if (d < bd) { bd = d; b = q; } } if (b) { const h = size(p.model)[1]; const [x, z] = L2W(p, (rP.chance(0.5) ? 1 : -1) * p.w * 0.36, p.d / 2 - 0.4); drops.push([b[0], R2(b[1] + 6.2), b[2], R2(x), R2(p.y + Math.min(h * 0.62, 4.6)), R2(z)]); } }
const rails = [];
for (const r of roads) for (let i = 2; i < r.pts.length - 2; i += 2) { const p = r.pts[i], t = nrm(r, i); if (p.out || Math.hypot(p[0], p[1]) > 470 || r.surface === 'dirt') continue; for (const s of [-1, 1]) { const o = r.width / 2 + 0.55, x = p[0] - t[1] * s * o, z = p[1] + t[0] * s * o, far = gy(p[0] - t[1] * s * (o + 6), p[1] + t[0] * s * (o + 6)); const drop = p.n.y - far; let cross = false; for (const q of roads) if (q !== r && nearestOnLine(q.pts, x, z).d < q.width / 2 + 2.2) cross = true; if (!cross && !p.n.bridge && drop > 1.7 && !(OC[cell(p[0] - t[1] * s * (o + 3), p[1] + t[0] * s * (o + 3))] === 4)) put('guardrail', x, z, Math.atan2(-t[1], t[0]) + (s > 0 ? Math.PI : 0), 1, null, 'gr'); } } void rails;
for (const r of roads) for (const q of roads) if (r !== q && r.width < 5) for (const en of [0, r.pts.length - 1]) { const p = r.pts[en], n = nearestOnLine(q.pts, p[0], p[1]); if (n.d < 3) { const t = nrm(q, n.i), s = rP.chance(0.5) ? 1 : -1, o = q.width / 2 + 0.8, ins = r.pts[en ? r.pts.length - 4 : 3], side = ((ins[0] - p[0]) * -t[1] + (ins[1] - p[1]) * t[0]) > 0 ? -1 : 1, x = p[0] - t[1] * side * o + t[0] * s, z = p[1] + t[0] * side * o + t[1] * s; if (okPole(x, z)) put('curve_mirror', x, z, Math.atan2(p[0] - x, p[1] - z)); } }
for (const [x, z, h] of [[-45, 98.5, 0], [-141, 86, 1.2], [21, -45, 0], [112.6, 47, -1.2], [-215, -49, 2.6], [29.6, 108, -1.57]]) { for (let i = 0; i < 3; i++) if (okPole(x + i * 0.75, z)) put('jizo', x + i * 0.75, z, h, 0.95 + i * 0.05); }
for (const id of ['pref', 'main', 'race']) { const r = roads.find((q) => q.id === id); for (let i = 40; i < r.pts.length; i += 60) for (const s of [1, -1]) { const p = r.pts[i], t = nrm(r, i), o = r.width / 2 + 1.0, x = p[0] - t[1] * s * o, z = p[1] + t[0] * s * o; if (Math.hypot(x, z) < 380 && okPole(x, z) && rP.chance(0.6)) put(rP.chance(0.5) ? 'busstop' : 'signboard', x, z, Math.atan2(t[1] * s, -t[0] * s)); } }
const ditches = [];   // 用水路 [x,z] 列
for (const [id, side, a, b] of [['farm1', 1, 0.12, 0.95], ['farm2', 1, 0.05, 0.95], ['west_farm', -1, 0.08, 0.92], ['lane_north', -1, 0.08, 0.95], ['race', -1, 0.12, 0.5], ['pref', -1, 0.61, 0.70], ['home', -1, 0.1, 0.42], ['lane_south', 1, 0.1, 0.9]]) {
  const r = roads.find((q) => q.id === id), n = r.pts.length; let cur = [];
  for (let i = Math.floor(n * a); i < n * b; i++) { const p = r.pts[i], t = nrm(r, i), o = r.width / 2 + 0.75, x = p[0] - t[1] * side * o, z = p[1] + t[0] * side * o; let ok = p.n.dr > 30; for (const q of roads) if (q !== r && nearestOnLine(q.pts, x, z).d < q.width / 2 + 0.9) ok = false; for (const d of drives) if (nearestOnLine([d.a, d.b], x, z).d < d.w / 2 + 0.5) ok = false; for (const l of poles) for (const w of l.pts) if (Math.hypot(w[0] - x, w[2] - z) < 0.6) ok = false; if (ok) cur.push([R2(x), R2(z)]); else { if (cur.length > 4) ditches.push(cur); cur = []; } } if (cur.length > 4) ditches.push(cur);
}
{ const rH = rs('flowers'); for (const f of fields) if (f.type === 'paddy' && rH.chance(0.16)) { const sd = rH.chance(0.5) ? 1 : -1, n = 3 + Math.floor(rH.range(0, 7)); let v = rH.range(-0.4, 0.2) * f.d; for (let i = 0; i < n; i++) { v += rH.range(0.35, 1.1); if (Math.abs(v) > f.d / 2) break; const p = L2W(f.o, sd * (f.w / 2 + 0.55 + rH.sym(0.18)), v); if (OC[cell(...p)] === 0) put('flower_a', p[0], p[1], rH.range(0, 6), rH.range(0.8, 1.15)); } }
  for (const p of plots) for (let i = 0; i < 6; i++) if (rH.chance(0.5)) { const q = L2W(p, rH.sym(p.w / 2 + p.side * 0.7), p.d / 2 + rH.range(1.5, p.front * 0.8)); if (OC[cell(...q)] === 0 || p.kind === 'home') put('flower_b', q[0], q[1], rH.range(0, 6), rH.range(0.8, 1.2)); } }
for (const f of fields) { const c = [f.o.x, f.o.z]; if (f.type === 'paddy' && rF.chance(0.16)) put('kakashi', c[0] + rF.sym(4), c[1] + rF.sym(6), rF.range(0, 6)); if (f.type === 'greenhouse') { const [gw, , gd] = size('greenhouse'), n = Math.max(1, Math.floor(f.w / (gw + 1.6))); for (let i = 0; i < n; i++) { const p = L2W(f.o, (i - (n - 1) / 2) * (gw + 1.6), 0), sc = Math.min(1, (f.d - 1) / gd); if (sc > 0.8) put('greenhouse', p[0], p[1], f.o.h, 1, f.level); } } if (f.type === 'paddy' && rF.chance(0.12)) { const p = L2W(f.o, f.w / 2 + 0.2, 0); if (OC[cell(...p)] === 0) put('haystack', p[0], p[1], 0); } if (rF.chance(0.35)) spot('farm', f.o.x + rF.sym(3), f.o.z + f.d / 2 + 0.8, Math.PI, { crop: f.crop }); }
for (const [x, z, h] of [[31, 40, 1.57], [-88, 21.5, 0], [84, 6.5, 0]]) if (okPole(x, z)) put('mujin', x, z, h);

// ---- 樹木
const rT = rs('trees'); const NEAR = [];
const tree = (id, x, z, s) => { const c = cell(x, z); if (c < 0 || OC[c] || blocked[c]) return false; put(id, x, z, R2(rT.range(0, 6.28)), R2(s)); return true; };
for (let j = -508; j < 508; j += 5.6) for (let i = -508; i < 508; i += 5.6) {
  const x = i + rT.sym(2.4), z = j + rT.sym(2.4), c = cell(x, z); if (c < 0) continue; const f = SF[c]; const k = rT.next(), sp = nzf.fbm(x / 70, z / 70, 3), y = gy(x, z);
  if (OC[c]) continue; let ok = true; for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { const o = OC[cell(x + dx, z + dz)]; if (o === 1 || o === 3 || o === 4 || o === 7) ok = false; }
  if (f === SURF.forest && ok) { if (k < 0.06) continue; const id = sp > 0.10 ? 'sugi' : sp < -0.30 ? 'take' : y > 55 && k < 0.3 ? 'matsu' : k < 0.5 ? 'broadleaf_a' : k < 0.9 ? 'broadleaf_b' : 'sugi'; tree(id, x, z, rT.range(0.8, 1.3)); }
  else if (f === SURF.rock && ok && k < 0.72) tree(k < 0.12 ? 'matsu' : k < 0.4 ? 'broadleaf_b' : k < 0.58 ? 'sugi' : 'bush', x, z, rT.range(0.6, 1)); else if (f === SURF.grass && ok) { const g = nzf.fbm(x / 34 + 50, z / 34, 2); if (g > 0.34 && k < 0.45) tree(k < 0.16 ? 'broadleaf_a' : k < 0.3 ? 'broadleaf_b' : k < 0.36 ? 'take' : 'bush', x, z, rT.range(0.7, 1.05)); else if (k < 0.035) tree('bush', x, z, rT.range(0.6, 1.1)); else if (k > 0.975) tree('susuki', x, z, rT.range(0.8, 1.2)); }
}
{ // 川べりの桜並木とススキ、参道の杉並木、石段脇
  for (let i = 0; i < river.length - 1; i++) { const a = river[i], b = river[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nzz = (b[0] - a[0]) / l; for (const s of [-1, 1]) { const q = (o) => [a[0] + nx * s * o, a[1] + nzz * s * o]; const p = q(RW / 2 + 9.5); if (a[1] > -110 && a[1] < 230 && i % 3 === 0 && !OC[cell(...p)]) put('sakura', p[0], p[1], rT.range(0, 6), R2(rT.range(0.85, 1.15))); for (let k = 0; k < 2; k++) { const w = q(RW / 2 + rT.range(1.5, 6)); const c = cell(...w); if (Math.hypot(...w) < 420 && OC[c] === 2 && rT.chance(0.55) && gy(...w) > RL + 0.3) put(rT.pick(['susuki', 'susuki', 'bush', 'rock_a', 'rock_b']), w[0], w[1], rT.range(0, 6), R2(rT.range(0.6, 1.2))); } } }
  const r = roads.find((q) => q.id === 'shrine'); for (let i = 14; i < r.pts.length; i += 3) for (const s of [-1, 1]) { const p = r.pts[i], t = nrm(r, i), o = 5.2 + rT.next(), x = p[0] - t[1] * s * o, z = p[1] + t[0] * s * o; if (OC[cell(x, z)] !== 4 && OC[cell(x, z)] !== 1) put('sugi', x, z, rT.range(0, 6), R2(rT.range(1.3, 1.6))); }
}
// 参道の石段
const S = P.shrine, sTop = L2W(S, 0, S.d / 2 + S.front - 1), sBot = [-250.5, -169], stairs = { a: [R2(sBot[0]), R2(sBot[1])], b: [R2(sTop[0]), R2(sTop[1])], ya: R2(roads.find((q) => q.id === 'shrine').pts.at(-1).n.y), yb: R2(S.y), width: 4 };
{ const h = Math.atan2(sBot[0] - sTop[0], sBot[1] - sTop[1]); put('torii', sBot[0] + Math.sin(h) * 3, sBot[1] + Math.cos(h) * 3, h, 1.1); put('torii', sTop[0] - Math.sin(h) * 2.4, sTop[1] - Math.cos(h) * 2.4, h, 0.85); const L = Math.hypot(sTop[0] - sBot[0], sTop[1] - sBot[1]); for (let k = 0; k <= L; k += 4) for (const s of [-1, 1]) { const t = k / L, x = lerp(sBot[0], sTop[0], t) + Math.cos(h) * s * (5 + rT.next()), z = lerp(sBot[1], sTop[1], t) - Math.sin(h) * s * (5 + rT.next()); put('sugi', x, z, rT.range(0, 6), R2(rT.range(1.2, 1.5))); } }

// ---- 清掃: 道路上・建物内・石段上の物を除く
const BIG = new Set(Object.values(POI_B).concat(['house_a', 'house_b', 'house_c', 'house_d', 'shop_a', 'shop_b', 'warehouse']));
const TREES = new Set(['sugi', 'matsu', 'broadleaf_a', 'broadleaf_b', 'sakura', 'take', 'bush', 'susuki', 'persimmon', 'rock_a', 'rock_b']);
const inB = (x, z, m) => { for (const p of plots) { const s = Math.sin(p.h), c = Math.cos(p.h), dx = x - p.x, dz = z - p.z; if (Math.abs(dx) < 40 && Math.abs(dz) < 40 && Math.abs(dx * c - dz * s) < p.w / 2 + m && Math.abs(dx * s + dz * c) < p.d / 2 + m) return p; } return null; };
let removed = 0; for (const id in inst) if (!BIG.has(id)) inst[id] = inst[id].filter((o) => {
  let ok = !inB(o.x, o.z, TREES.has(id) ? 1.2 : 0.12); if (ok) for (const r of roads) { const n = nearestOnLine(r.pts, o.x, o.z); if (n.d < r.width / 2 + (TREES.has(id) ? 1.0 : 0.15)) { ok = false; break; } }
  if (ok && nearestOnLine([[...stairs.a], [...stairs.b]], o.x, o.z).d < (id === 'torii' ? 0 : 2.8)) ok = false; if (ok && nearestOnLine(rail, o.x, o.z).d < 2.4) ok = false; if (ok && Math.hypot(o.x - pois.spawn.x, o.z - pois.spawn.z) < 1.6) ok = false; if (!ok) removed++; return ok;
});
// 建物の床高は敷地高、その他は地形。最低点に合わせて浮きを防ぐ
const out = {}; let count = 0; for (const id of Object.keys(inst).sort()) { out[id] = inst[id].map((o) => { let y = o.y ?? gy(o.x, o.z); if (BIG.has(id) && o.y != null) { const g = gy(o.x, o.z); if (Math.abs(g - o.y) > 0.6) console.warn('pad mismatch', id, o.tag, R2(g), R2(o.y)); y = o.y; } if (TREES.has(id)) y -= 0.05; const a = [R1(o.x), R2(y), R1(o.z), R2(((o.ry % 6.283185) + 6.283185) % 6.283185), R2(o.s)]; if (!TREES.has(id)) { a[0] = R2(o.x); a[2] = R2(o.z); a[3] = R3(((o.ry % 6.283185) + 6.283185) % 6.283185); } if (o.tag && o.tag !== 'gr') a.push(o.tag); count++; return a; }); }
// 踏切
const cr = []; { const r = roads.find((q) => q.id === 'pref'); let b = 1e9, bi = 0; r.pts.forEach((p, i) => { const d = nearestOnLine(rail, p[0], p[1]).d; if (d < b) { b = d; bi = i; } }); const p = r.pts[bi], t = nrm(r, bi); cr.push({ x: R2(p[0]), y: R2(p.n.y), z: R2(p[1]), heading: R2(Math.atan2(t[0], t[1])), width: r.width, road: 'pref' }); for (const s of [-1, 1]) { const x = p[0] + t[0] * s * 5 - t[1] * -s * (r.width / 2 + 0.9) * -1, z = p[1] + t[1] * s * 5 + t[0] * -s * (r.width / 2 + 0.9) * -1; (out.crossing ||= []).push([R2(x), R2(gy(x, z)), R2(z), R3(((Math.atan2(t[0] * s, t[1] * s)) + 6.283185) % 6.283185), 1]); } }
const bridges = []; for (const r of roads) { let s = -1; r.pts.forEach((p, i) => { if (p.n.bridge && s < 0) s = i; if (!p.n.bridge && s >= 0) { bridges.push({ road: r.id, width: r.width, pts: r.pts.slice(Math.max(0, s - 2), i + 2).map((q) => [R2(q[0]), R2(q.n.y), R2(q[1])]) }); s = -1; } }); }
{ let s = -1; rail.forEach((p, i) => { const b = riverD(p[0], p[1]) < RW / 2 + 5; if (b && s < 0) s = i; if (!b && s >= 0) { bridges.push({ rail: true, width: 3, pts: rail.slice(s - 1, i + 1).map((q) => [R2(q[0]), railY - 0.25, R2(q[1])]) }); s = -1; } }); }
const world = {
  version: 1, instances: out,
  fields: fields.map((f) => ({ type: f.type, grow: R2(f.type === 'paddy' ? 0.35 + 0.65 * Math.min(1, Math.max(0, 0.62 + nz2(f.o.x / 55, f.o.z / 55) * 0.6 + ((Math.abs(f.o.x * 7.3 + f.o.z * 3.1) % 1) - 0.5) * 0.35)) : 1), crop: f.crop, poly: f.poly, level: R2(f.level), angle: R3(f.o.h) })), loot, parking, npcSpots,
  heightmap: { file: 'data/heightmap.bin', size: N, cell: 2, min: R3(mn), max: R3(mx) }, surface: { file: 'data/surface.bin', size: 1024, classes: SURF },
  roads: roads.map((r) => ({ id: r.id, name: r.name, width: r.width, surface: r.surface, lanes: r.lanes, pts: r.pts.filter((p) => !p.out).map((p) => [R2(p[0]), R2(p.n.y), R2(p[1])]) })),
  river: { width: RW, level: RL, pts: river.filter((_, i) => i % 2 === 0 || i === river.length - 1).map((p) => [R1(p[0]), R1(p[1])]) }, portals, railway: { y: railY, pts: rail.map((p) => [R2(p[0]), R2(p[1])]) },
  sizes: SIZE, racetrack: { ...race, y: R2(RACE_Y), finish: { x: race.cx + race.r, z: 160 }, note: 'src/world/geom.js trackPoint(track,s,lane)' }, bridges, poles, drops, ditches, walls, paths: PATHS.map((p) => ({ id: p.id, w: p.w, pts: p.pl.filter((_, i) => i % 3 === 0 || i === p.pl.length - 1).map((q) => [R1(q[0]), R1(q[1])]) })), sheds: sheds.map((o) => [R1(o.x), R1(o.z)]), crossings: cr, stairs, drives: drives.map((d) => ({ a: d.a.map(R1), b: d.b.map(R1), w: d.w, s: d.s })),
  plots: plots.map((p) => ({ id: p.id, model: p.model, x: R2(p.x), z: R2(p.z), y: R2(p.y), heading: R3(p.h), w: R1(p.w), d: R1(p.d), side: R1(p.side), front: R1(p.front), back: R1(p.back), kind: p.kind, gate: p.gx != null ? L2W(p, p.gx, p.d / 2 + p.front + 1.3).map(R1) : undefined })), hidden: Object.fromEntries(Object.entries(HID).map(([k, v]) => [k, { x: v.x, z: v.z, heading: v.h, y: R2(v.y ?? gy(v.x, v.z)) }])),
};
const oi = process.argv.indexOf('--out'), D = oi > 0 ? process.argv[oi + 1] : path.join(ROOT, 'data');
fs.writeFileSync(path.join(D, 'world.json'), JSON.stringify(world)); fs.writeFileSync(path.join(D, 'heightmap.bin'), Buffer.from(u16.buffer)); fs.writeFileSync(path.join(D, 'surface.bin'), Buffer.from(SF));
console.log(`houses ${houses} plots ${plots.length} fields ${fields.length} inst ${count} poles ${out.denchu?.length} bridges ${bridges.length} ditches ${ditches.length} removed ${removed} h[${mn.toFixed(1)},${mx.toFixed(1)}]`);
console.log(Object.entries(out).map(([k, v]) => k + ':' + v.length).join(' '));
export { world, G, SF };
