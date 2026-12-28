// 仕上げ: 崖のならし・神社の石段・塀の天端と基礎・人と車の重なり・建設現場・質屋の前庭
import { smooth, clamp, lerp } from '../../src/world/geom.js';
import { near2 } from './base.mjs';
import { N } from './land.mjs';
const R2 = (v) => Math.round(v * 100) / 100, L2 = (o, x, z) => { const s = Math.sin(o.h), c = Math.cos(o.h); return [o.x + x * c + z * s, o.z - x * s + z * c]; };

/** 川の崖に残る1点ごとの刃（貝殻状の尾根）をならす。水の床・道・敷地・決まった立ち位置は動かさない */
export function smoothCliffs(L, WET, keep) {
  const h = L.h, M = new Uint8Array(N * N); let n = 0;
  for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) { const k = j * N + i; if (WET[k] === 1 || WET[k] === 2 || L.CD[k] < 30 || L.RD[k] < 5) continue; const g = Math.max(Math.abs(h[k + 1] - h[k - 1]), Math.abs(h[k + N] - h[k - N])) / 2; if (g < 1.05) continue; if (keep(i - 512, j - 512)) continue; M[k] = 1; n++; }
  const t = new Float32Array(N * N), a = new Float32Array(9);
  for (let q = 0; q < 5; q++) { t.set(h); for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) { const k = j * N + i; if (!M[k]) continue; let s = 0, c = 0; for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) { a[c++] = t[k + b * N + d]; s += t[k + b * N + d] * (b && d ? 1 : b || d ? 2 : 4); } a.sort(); h[k] = q < 2 ? lerp(t[k], a[4], 0.75) : lerp(t[k], s / 16, 0.7); } }
  return n;
}
/** 石段の下の地面を一定の勾配の斜面にする（段と耳石は描画側が同じ直線に沿って積む） */
export function shapeStairs(L, S) {
  const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, w = S.width / 2 + 0.55, m = 4;
  L.stamp(Math.min(S.a[0], S.b[0]) - 8, Math.min(S.a[1], S.b[1]) - 3, Math.max(S.a[0], S.b[0]) + 8, Math.max(S.a[1], S.b[1]) + 3, (x, z, k) => { const px = x - S.a[0], pz = z - S.a[1], t = px * ux + pz * uz, s = Math.abs(px * uz - pz * ux); if (t < -1.6 || t > len + 0.9 || s > w + m) return; const e = Math.max(smooth(0, -1.6, t), smooth(len, len + 0.9, t)); L.h[k] = lerp(lerp(S.ya, S.yb, clamp(t / len, 0, 1)) - 0.06, L.h[k], Math.max(e, smooth(w, w + m, s))); });
}
/** 県道側から現場へ降りる坂 */
export function shapeRamp(L, a, b, ya, yb, w) { const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len; L.stamp(Math.min(a[0], b[0]) - 6, Math.min(a[1], b[1]) - 6, Math.max(a[0], b[0]) + 6, Math.max(a[1], b[1]) + 6, (x, z, k) => { const px = x - a[0], pz = z - a[1], t = px * ux + pz * uz, s = Math.abs(px * uz - pz * ux); if (t < 0 || t > len || s > w + 3) return; const y = lerp(ya, yb, smooth(0, 1, t / len)); L.h[k] = lerp(y, L.h[k], smooth(w, w + 3, s)); }); }

/** ブロック塀: つながった塀の天端をそろえ、下は地面まで基礎を下ろし、継ぎ目に控え柱を立てる */
export function levelWalls(list, gy, W) {
  { // 段差2m超の土手をまたぐ列は、低い側と斜面の板を置かない
    const st = list.filter((a) => { const c = Math.cos(a[3]), s = -Math.sin(a[3]); return Math.abs(gy(a[0] - c, a[2] - s) - gy(a[0] + c, a[2] + s)) > 1.7; }), n0 = list.length; const cut = new Set(st); for (const q of st) { const hi = Math.max(gy(q[0] - 2, q[2]), gy(q[0] + 2, q[2]), gy(q[0], q[2] - 2), gy(q[0], q[2] + 2)); for (const a of list) if (Math.hypot(a[0] - q[0], a[2] - q[2]) < 7 && gy(a[0], a[2]) < hi - 2) cut.add(a); } for (let i = list.length - 1; i >= 0; i--) if (cut.has(list[i])) list.splice(i, 1); console.log('土手をまたぐ塀を外した', n0 - list.length); }
  const n = list.length, id = list.map((_, i) => i), find = (i) => { while (id[i] !== i) i = id[i] = id[id[i]]; return i; };
  const G = new Map(), key = (x, z) => Math.floor(x / 4) * 4096 + Math.floor(z / 4); list.forEach((a, i) => { const k = key(a[0], a[2]); if (!G.has(k)) G.set(k, []); G.get(k).push(i); });
  const nb = list.map((a, i) => { const o = []; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) for (const j of G.get(key(a[0] + p * 4, a[2] + q * 4)) || []) if (j !== i && Math.hypot(list[j][0] - a[0], list[j][2] - a[2]) < 2.55) o.push(j); return o; });
  nb.forEach((o, i) => { for (const j of o) id[find(i)] = find(j); });
  const ends = (a) => { const c = Math.cos(a[3]), s = -Math.sin(a[3]); return [[a[0] - c, a[2] - s], [a[0] + c, a[2] + s]]; }, C = new Map(); for (let i = 0; i < n; i++) { const k = find(i); if (!C.has(k)) C.set(k, []); C.get(k).push(i); }
  let lev = 0, step = 0; for (const c of C.values()) { const g = c.map((i) => gy(list[i][0], list[i][2])), hi = Math.max(...g), lo = Math.min(...g); if (hi - lo <= 0.95) { for (const i of c) list[i][1] = R2(hi); lev++; } else { c.forEach((i, q) => { list[i][1] = Math.ceil((g[q] - 0.03) / 0.2) * 0.2; }); for (let r = 0; r < 6; r++) for (const i of c) for (const j of nb[i]) if (list[j][1] - list[i][1] > 0.21) list[i][1] = Math.min(list[j][1] - 0.2, list[i][1] + 0.4); for (const i of c) list[i][1] = R2(list[i][1]); step++; } }
  let foot = 0, post = 0; const done = new Set(); list.forEach((a, i) => { const E = ends(a), c = Math.sin(a[3]) * 0.3, s = Math.cos(a[3]) * 0.3; let lo = 1e9; for (const [x, z] of [...E, [a[0], a[2]]]) lo = Math.min(lo, gy(x + c, z + s), gy(x - c, z - s)); if (a[1] - lo > 0.05) { const y0 = lo - 0.15; W.box(a[0], (y0 + a[1]) / 2, a[2], 1.0, (a[1] - y0) / 2, 0.095, a[3], 'con'); foot++; }
    for (const j of nb[i]) { const k = i < j ? i * 8192 + j : j * 8192 + i; if (done.has(k)) continue; done.add(k); const F = ends(list[j]); let b = null, bd = 1.0; for (const p of E) for (const q of F) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; b = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; } } if (!b || bd < 0.03) continue; const top = Math.max(a[1], list[j][1]) + 1.41, y0 = gy(...b) - 0.35, tn = Math.abs(Math.sin(a[3] - list[j][3])) > 0.5; W.box(b[0], (y0 + top) / 2, b[1], tn ? 0.1 : bd / 2 + 0.03, (top - y0) / 2, 0.1, a[3], 'blk'); post++; } });
  console.log('塀 そろえた列', lev, '段にした列', step, '基礎', foot, '控え柱', post);
}

/** 決まった立ち位置（場面・村人の一日・立ち位置）と駐車の車体を照らし合わせ、重なりをなくす */
export function settlePeople({ npcSpots, parking, npcs, pois, dims, lots, out, size, gy, blocked }) {
  const P = [], at = (s) => { if (Array.isArray(s)) return [s[0], s[1]]; const p = pois.find((q) => q.id === s?.poi); if (!p) return null; const f = s.f ?? 8, e = s.s ?? 0, sh = Math.sin(p.heading), ch = Math.cos(p.heading); return [p.x + sh * f + ch * e, p.z + ch * f - sh * e]; };
  for (const s of npcs.ambient.scenes) for (const c of s.cast) P.push([s.at[0] + c[2], s.at[1] + c[3]]); for (const v of npcs.villagers) for (const r of v.routine) if (!['indoor', 'sleep', 'bath', 'drivebus', 'drivegarbage'].includes(r[1])) { const q = at(r[2]); if (q) P.push(q); }
  const half = (p) => { let a = 0, b = 0; for (const t of p.types) if (dims[t]) { a = Math.max(a, dims[t][0] / 2); b = Math.max(b, dims[t][2] / 2); } return [a, b]; }, over = (p, x, z, m) => { const [a, b] = half(p), s = Math.sin(p.heading), c = Math.cos(p.heading), dx = x - p.x, dz = z - p.z; return Math.abs(dx * c - dz * s) < a + m && Math.abs(dx * s + dz * c) < b + m; };
  const solid = []; for (const id in out) { if (/flower|wild|fern|susuki|reed|pebble/.test(id)) continue; const q = size(id); for (const a of out[id]) solid.push([a[0], a[2], a[3], q[0] * a[4] * 0.45, q[2] * a[4] * 0.45, a[1]]); }
  const clear = (p) => { const [a, b] = half(p); if (P.some((q) => over(p, q[0], q[1], 0.42))) return false; if (parking.some((q) => q !== p && !q.skip && (over(q, p.x, p.z, a + 0.25) || over(p, q.x, q.z, half(q)[0] + 0.25)))) return false; const y = gy(p.x, p.z), O = { x: p.x, z: p.z, h: p.heading }; for (const u of [-1, 0, 1]) for (const v of [-1, -0.33, 0.33, 1]) { const [x, z] = L2(O, u * a, v * b); if (blocked(x, z) || Math.abs(gy(x, z) - y) > 0.45) return false; for (const s of solid) { if (Math.abs(s[0] - x) > 9 || Math.abs(s[1] - z) > 9 || s[5] > y + 2) continue; const c = Math.cos(s[2]), n = Math.sin(s[2]), dx = x - s[0], dz = z - s[1]; if (Math.abs(dx * c - dz * n) < s[3] + 0.1 && Math.abs(dx * n + dz * c) < s[4] + 0.1) return false; } } return true; };
  let mv = 0, sp = 0; for (const p of parking) { if (!P.some((q) => over(p, q[0], q[1], 0.42))) continue; const x = p.x, z = p.z, c = Math.cos(p.heading), s = Math.sin(p.heading); let ok = false; for (let r = 0.4; r < 9 && !ok; r += 0.4) for (const [u, v] of [[r, 0], [-r, 0], [0, -r], [0, r], [r, -r / 2], [-r, -r / 2]]) { p.x = R2(x + c * u + s * v); p.z = R2(z - s * u + c * v); if (clear(p)) { ok = true; break; } } console.log('  駐車', p.owner, x, z, ok ? `→ ${p.x} ${p.z}` : '動かせない'); if (!ok) { p.x = x; p.z = z; } else mv++; }
  for (const s of npcSpots) { const hit = () => parking.some((p) => over(p, s.x, s.z, 0.45)); if (!hit()) continue; const x = s.x, z = s.z, y = gy(x, z); let ok = false; for (let r = 0.3; r < 4 && !ok; r += 0.3) for (let q = 0; q < 16; q++) { s.x = Math.round((x + Math.cos(q * 0.3927) * r) * 10) / 10; s.z = Math.round((z + Math.sin(q * 0.3927) * r) * 10) / 10; if (!hit() && !blocked(s.x, s.z) && Math.abs(gy(s.x, s.z) - y) < 0.28) { ok = true; break; } } if (!ok) { s.x = x; s.z = z; console.log('  立ち位置を動かせない', x, z); } else sp++; }
  // 立っている人どうしは0.8m以上あける。話の場面の人の足もとに小物を置かない
  const sc = []; for (const s of npcs.ambient.scenes) for (const c of s.cast) sc.push([s.at[0] + c[2], s.at[1] + c[3]]);
  npcSpots.forEach((s, i) => { const hit = () => npcSpots.some((q, j) => j < i && Math.hypot(q.x - s.x, q.z - s.z) < 0.8) || sc.some((q) => Math.hypot(q[0] - s.x, q[1] - s.z) < 0.8); if (!hit()) return; const x = s.x, z = s.z, y = gy(x, z); for (let r = 0.9; r < 3; r += 0.3) for (let q = 0; q < 16; q++) { s.x = Math.round((x + Math.cos(q * 0.3927) * r) * 10) / 10; s.z = Math.round((z + Math.sin(q * 0.3927) * r) * 10) / 10; if (!hit() && !blocked(s.x, s.z) && !parking.some((p) => over(p, s.x, s.z, 0.45)) && Math.abs(gy(s.x, s.z) - y) < 0.28) { sp++; return; } } s.x = x; s.z = z; console.log('  人どうしを離せない', x, z); });
  for (const id of ['crate', 'melon_box', 'bucket', 'planter', 'daikon']) if (out[id]) out[id] = out[id].filter((a) => !sc.some((q) => Math.hypot(q[0] - a[0], q[1] - a[2]) < 0.72));
  console.log('人と車: 動かした車', mv, '動かした立ち位置', sp);
}

/** 描画側がそのまま積む箱と丸棒。solid=1 は当たり判定つき */
export function makeWorks() { const pal = {}, w = { pal, boxes: [], beams: [] }; const C = { con: ['#a29f95', ''], blk: ['#9b9a92', ''], slab: ['#b3b1a8', ''], steel: ['#8a3f2a', 'PAINT'], tube: ['#a9b2b3', 'PAINT'], plank: ['#a98a5c', 'WOOD'], white: ['#d8dbd6', 'PAINT'], band: ['#3f7a58', 'PAINT'], sheet: ['#3d6f8f', 'PAINT'], rebar: ['#6d4a35', 'RUST'], sand: ['#a58c66', ''], ply: ['#b08d58', 'WOOD'], stone: ['#aaa69b', ''], stone2: ['#98958b', ''] }; const c = (k) => { pal[k] = C[k]; return k; };
  w.box = (x, y, z, hx, hy, hz, ry, k, solid = 0) => { w.boxes.push([R2(x), R2(y), R2(z), R2(hx), R2(hy), Math.round(hz * 1000) / 1000, Math.round(ry * 1000) / 1000, c(k), solid]); }; w.beam = (a, b, r, k) => { w.beams.push([...a.map(R2), ...b.map(R2), r, c(k)]); }; return w; }

/** リゾート建設現場: 鉄骨の建物と足場、基礎、仮囲い、資材 */
export function buildSite(W, gy, put) {
  const Y = 7.6, X0 = -94, X1 = -79, Z0 = -355, Z1 = -343.4, F = 3.5, nx = 3, nz = 2, bx = (i) => lerp(X0, X1, i / nx), bz = (j) => lerp(Z0, Z1, j / nz), cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  W.box(cx, Y + 0.12, cz, (X1 - X0) / 2 + 0.5, 0.3, (Z1 - Z0) / 2 + 0.5, 0, 'con', 1); // べた基礎
  const H = (x, z, y0, y1) => { const y = (y0 + y1) / 2, e = (y1 - y0) / 2; W.box(x, y, z, 0.15, e, 0.012, 0, 'steel'); W.box(x, y, z - 0.14, 0.15, e, 0.014, 0, 'steel'); W.box(x, y, z + 0.14, 0.15, e, 0.014, 0, 'steel', 0); }, I = (x0, z0, x1, z1, y) => { const l = Math.hypot(x1 - x0, z1 - z0) / 2, ry = Math.atan2(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; W.box(mx, y, mz, 0.012, 0.2, l, ry, 'steel'); W.box(mx, y + 0.2, mz, 0.1, 0.014, l, ry, 'steel'); W.box(mx, y - 0.2, mz, 0.1, 0.014, l, ry, 'steel'); };
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const top = Y + 0.42 + F * (i === nx ? 2 : 3) + (i === nx ? 0.9 : 0.25); H(bx(i), bz(j), Y + 0.42, top); W.box(bx(i), Y + 0.47, bz(j), 0.3, 0.05, 0.3, 0, 'con', 0); W.boxes.push([R2(bx(i)), Y + 2, R2(bz(j)), 0.17, 1.6, 0.17, 0, 'steel', 2]); }
  for (let f = 1; f <= 3; f++) { const y = Y + 0.42 + F * f - 0.2; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { if (i < nx && !(f === 3 && i === nx - 1)) I(bx(i), bz(j), bx(i + 1), bz(j), y); if (j < nz && !(f === 3 && i === nx)) I(bx(i), bz(j), bx(i), bz(j + 1), y); } }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const mx = (bx(i) + bx(i + 1)) / 2, mz = (bz(j) + bz(j + 1)) / 2, y = Y + 0.42 + F; W.box(mx, y + 0.08, mz, (bx(1) - bx(0)) / 2 - 0.02, 0.07, (bz(1) - bz(0)) / 2 - 0.02, 0, 'slab'); if (i < 2 && j === 0) W.box(mx, y + F + 0.08, mz, (bx(1) - bx(0)) / 2 - 0.02, 0.07, (bz(1) - bz(0)) / 2 - 0.02, 0, 'slab'); }
  // 奥の壁は外壁の下地まで。2階の床に型枠の合板と鉄筋
  for (let i = 0; i < nx; i++) for (let k = 0; k < 4; k++) W.box(lerp(bx(i), bx(i + 1), (k + 0.5) / 4), Y + 0.42 + F / 2, Z0 + 0.02, 0.6, F / 2 - 0.25, 0.05, 0, k % 2 ? 'slab' : 'con', k === 0 ? 0 : 0); W.boxes.push([cx, Y + 2, Z0, (X1 - X0) / 2, 1.7, 0.12, 0, 'con', 2]);
  for (let k = 0; k < 18; k++) { const x = lerp(X0 + 0.3, X1 - 0.3, k / 17); W.beam([x, Y + 0.5 + F, Z1 - 0.2], [x, Y + 1.25 + F + (k % 3) * 0.08, Z1 - 0.2], 0.011, 'rebar'); }
  // 枠組足場: 道側と東側。建地・布・筋かい・足場板・昇降の階段・養生シート
  const scaf = (a, b, nrm, floors, sheet) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 1.8), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, ry = Math.atan2(ux, uz), P = (t, o, y) => [a[0] + ux * t + nrm[0] * o, Y + y, a[1] + uz * t + nrm[1] * o], s = l / n, h = 1.8;
    for (let i = 0; i <= n; i++) { for (const o of [0, 0.85]) { W.beam(P(i * s, o, 0), P(i * s, o, floors * h + 1), 0.024, 'tube'); const q = P(i * s, o, 0.02); W.box(q[0], q[1], q[2], 0.08, 0.02, 0.08, ry, 'tube'); } for (let f = 1; f <= floors; f++) W.beam(P(i * s, 0, f * h - 0.08), P(i * s, 0.85, f * h - 0.08), 0.02, 'tube'); }
    for (let f = 1; f <= floors; f++) { const y = f * h; for (const o of [0, 0.85]) for (const e of o ? [0.45, 0.92, -0.06] : [-0.06]) W.beam(P(0, o, y + e), P(l, o, y + e), 0.02, 'tube'); for (let i = 0; i < n; i++) for (const o of [0.21, 0.63]) { if ((i * 5 + f * 3) % 11 === 0) continue; const q = P((i + 0.5) * s, o, y - 0.02); W.box(q[0], q[1], q[2], 0.19, 0.022, s / 2 - 0.01, ry, (i + f) % 4 ? 'plank' : 'tube'); } }
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) if ((i + f) % 2 === 0) { W.beam(P(i * s, 0.87, f * h + 0.1), P((i + 1) * s, 0.87, (f + 1) * h - 0.15), 0.013, 'tube'); W.beam(P((i + 1) * s, 0.87, f * h + 0.1), P(i * s, 0.87, (f + 1) * h - 0.15), 0.013, 'tube'); }
    for (const [i, f] of sheet) { const q = P((i + 0.5) * s, 0.92, (f + 0.5) * h); W.box(q[0], q[1], q[2], 0.008, h / 2 - 0.03, s / 2 - 0.02, ry, 'sheet'); }
    const m = P(l / 2, 0.42, 1); W.boxes.push([R2(m[0]), R2(m[1]), R2(m[2]), 0.48, 1, R2(l / 2), R2(ry), 'tube', 2]);
  };
  scaf([X0 - 0.2, Z1 + 0.95], [X1 + 0.3, Z1 + 0.95], [0, 1], 5, [[0, 2], [1, 2], [0, 3], [1, 3], [2, 3], [0, 4], [1, 4], [2, 4], [3, 4], [5, 4], [6, 3], [6, 4], [7, 3], [7, 4], [7, 2]]);
  scaf([X1 + 0.95, Z1 - 0.4], [X1 + 0.95, Z0], [1, 0], 4, [[4, 1], [5, 1], [3, 2], [4, 2], [5, 2], [2, 3], [3, 3], [4, 3], [5, 3]]);
  // 手前の棟の基礎: 立ち上がりと鉄筋、型枠
  { const x0 = -67.5, x1 = -55.5, z0 = -355, z1 = -346.4, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; for (const [x, z, a, b] of [[mx, z0, 6, 0.12], [mx, z1, 6, 0.12], [x0, mz, 0.12, 4.3], [x1, mz, 0.12, 4.3], [mx, mz, 0.12, 4.3], [-64.5, mz, 0.1, 4.3]]) { W.box(x, Y + 0.05, z, a + 0.18, 0.12, b + 0.18, 0, 'con'); W.box(x, Y + 0.36, z, a, 0.32, b, 0, 'slab', 1); const n = Math.round((a + b) * 2 / 0.6); for (let k = 0; k <= n; k++) { const t = k / n * 2 - 1, X = x + (a > b ? t * a : 0), Z = z + (a > b ? 0 : t * b); W.beam([X, Y + 0.6, Z], [X, Y + 1.15 + (k * 7 % 5) * 0.03, Z], 0.01, 'rebar'); } } for (let k = 0; k < 5; k++) W.box(x1 + 0.2, Y + 0.45, z0 + 1 + k * 0.95, 0.02, 0.45, 0.45, 0, 'ply'); }
  // 仮囲い: 道側と北側。出入口は坂の幅だけ空ける
  const fence = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.8)), ry = Math.atan2(x1 - x0, z1 - z0), g = []; for (let i = 0; i <= n; i++) g.push(gy(lerp(x0, x1, i / n), lerp(z0, z1, i / n))); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = lerp(x0, x1, t), z = lerp(z0, z1, t), y = Math.max(g[i], g[i + 1]), b = Math.min(g[i], g[i + 1]) - 0.1, e = i % 2 ? 0.02 : 0.026; W.box(x, (y + 2.35 + b) / 2, z, e, (y + 2.35 - b) / 2, l / n / 2 - 0.008, ry, 'white', 1); W.box(x, y + 1.95, z, e + 0.004, 0.16, l / n / 2 - 0.004, ry, 'band'); } for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n), s = Math.cos(ry) * 0.06, c = -Math.sin(ry) * 0.06; W.beam([x - s, g[i], z - c], [x - s, g[i] + 2.42, z - c], 0.026, 'tube'); } };
  fence(-43.4, -356.6, -43.4, -339.4); fence(-43.4, -328.4, -43.4, -311.4); fence(-101, -357.2, -43.4, -357.2);
  for (const z of [-339.2, -328.6]) { const y = gy(-43.4, z); W.box(-43.4, y + 1.4, z, 0.11, 1.6, 0.11, 0, 'steel', 1); } // 門柱
  // 資材: H鋼の束・鋼管・鉄筋・合板と角材・砂の山・土のう
  for (let k = 0; k < 5; k++) { const y = Y + 0.24 + (k > 2 ? 0.32 : 0), x = -92.6 + (k % 3) * 0.5 + (k > 2 ? 0.25 : 0), z = -311.2; W.box(x, y, z, 0.012, 0.14, 3, 0, 'steel'); for (const e of [-0.14, 0.14]) W.box(x, y + e, z, 0.14, 0.012, 3, 0, 'steel'); } for (const z of [-313.2, -309.4]) W.box(-92.1, Y + 0.04, z, 0.9, 0.05, 0.06, 0, 'plank'); W.boxes.push([-92.1, Y + 0.35, -311.2, 0.75, 0.35, 3, 0, 'steel', 2]);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 7 - r; k++) { const z = -312.3 + k * 0.31 + r * 0.155, y = Y + 0.24 + r * 0.27; W.beam([-73.6, y, z], [-69.2, y, z], 0.15, 'tube'); } for (const x of [-72.8, -70]) W.box(x, Y + 0.04, -311.4, 0.06, 0.05, 1.3, 0, 'plank'); W.boxes.push([-71.4, Y + 0.5, -311.4, 2.2, 0.5, 1.1, 0, 'tube', 2]);
  for (let k = 0; k < 14; k++) W.beam([-82 + (k % 7) * 0.07, Y + 0.12 + Math.floor(k / 7) * 0.06, -341.4], [-82 + (k % 7) * 0.075 - 0.1, Y + 0.12 + Math.floor(k / 7) * 0.06, -336.6], 0.022, 'rebar');
  for (let k = 0; k < 9; k++) W.box(-55 + (k % 3) * 0.02, Y + 0.12 + k * 0.026, -308.9 + (k % 2) * 0.02, 0.92, 0.012, 0.46, 0.04 * (k % 2), 'ply'); for (let k = 0; k < 12; k++) W.box(-51.9 + (k % 4) * 0.13, Y + 0.12 + Math.floor(k / 4) * 0.12, -309, 0.05, 0.05, 1.6, 0, 'plank');
  for (let k = 0; k < 7; k++) { const a = k * 0.9; W.box(-94.6 + Math.cos(a) * (0.5 + k * 0.1), Y + 0.1 + (k < 3 ? 0.17 : 0), -323 + Math.sin(a) * (0.5 + k * 0.1), 0.28, 0.1, 0.18, a, 'sand'); }
  for (const [id, x, z, h] of [['cone', -78.6, -341, 0], ['cone', -86.4, -340.6, 0], ['cone', -95, -340.8, 0], ['drum', -77.2, -354.4, 0], ['drum', -76.5, -354.2, 1], ['tire', -69, -356, 0], ['bucket', -89.5, -340.9, 0], ['barricade', -61.5, -345.2, 0], ['barricade', -64.6, -345.2, 0]]) put(id, x, z, h, 1);
}
/** 質屋の前庭: 石畳の道・砂利・生け垣・灯籠 */
export function pawnYard(W, { gy, put, street, SF, SURF, OC, cell, out }) {
  for (let z = -101.5; z < -90.4; z++) for (let x = 30.5; x < 39.5; x++) { const c = cell(x, z); if (OC[c] !== 1) SF[c] = SURF.gravel; } street.tidy.push([29.5, -102, 39.6, -90]);
  for (let i = 0; i < 13; i++) for (let j = 0; j < 3; j++) { const x = 29.7 + i * 0.76, z = -96 + (j - 1) * 0.74 + (i % 2 ? 0.05 : -0.05), k = (i * 7 + j * 5) % 4; W.box(x, gy(x, z) - 0.06, z, 0.365, 0.1, 0.355, 0, k > 1 ? 'stone' : 'stone2'); }
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const x = 29.9 + i * 0.8, z = -96 + s * 1.24; W.box(x, gy(x, z) - 0.03, z, 0.385, 0.11, 0.07, 0, 'stone2'); }
  for (const id of ['susuki', 'bush', 'shrub_a', 'shrub_b', 'wild_a', 'wild_b', 'flower_a', 'flower_b', 'hedge']) if (out[id]) out[id] = out[id].filter((a) => !(a[0] > 29.6 && a[0] < 39.4 && a[2] > -102.6 && a[2] < -89.4));
  for (const z of [-101.2, -99.75, -98.3, -93.7, -92.25, -90.8]) put('hedge', 31.1, z, 1.57, 0.68);
  put('lantern', 32.9, -98.3, 1.57, 0.85); put('lantern', 32.9, -93.7, 1.57, 0.85); put('nobori_b', 38.7, -98.6, 4.71, 1); put('bench', 38.7, -91.6, 4.71, 1); put('planter', 38.8, -98.0 + 0.1, 4.71, 1); put('planter', 38.8, -94.0, 4.71, 1); put('rock_a', 34.0, -99.6, 0.6, 0.6); put('shrub_a', 35.6, -100.6, 2, 0.6); put('rock_a', 34.4, -91.2, 2, 0.55); put('shrub_b', 35.4, -90.9, 1, 0.6); put('flower_a', 36.4, -100.8, 0, 0.8);
}
void near2;

/** ゲートボールのコート: 白線・門・上がり杭・審判の机と得点板。寸法は activities.json の試合と同じ */
export function gateCourt(W, gy, put, g, out) {
  const { x, z, halfX: X, halfZ: Z } = g, ln = (cx, cz, hx, hz) => { const n = Math.max(1, Math.round(Math.max(hx, hz) / 0.8)), v = hz > hx; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n * 2 - 1, px = cx + (v ? 0 : k * hx), pz = cz + (v ? k * hz : 0); W.box(px, gy(px, pz) + 0.004, pz, v ? hx : hx / n, 0.012, v ? hz / n : hz, 0, 'white'); } };
  for (const s of [-1, 1]) { ln(x + s * X, z, 0.035, Z); ln(x, z + s * Z, X + 0.035, 0.035); }
  for (let u = -1; u <= 1; u += 2) for (let v = -1; v <= 1; v += 2) W.beam([x + u * X, gy(x + u * X, z + v * Z), z + v * Z], [x + u * X, gy(x + u * X, z + v * Z) + 0.45, z + v * Z], 0.03, 'band');
  { const S = g.start; ln(S.x, S.z - 0.6, 0.6, 0.03); ln(S.x - 0.6, S.z, 0.03, 0.6); ln(S.x + 0.6, S.z, 0.03, 0.6); }
  for (const q of g.gates) { const c = Math.cos(q.ry), s = Math.sin(q.ry), w = g.width / 2, y = gy(q.x, q.z), a = [q.x - c * w, y, q.z + s * w], b = [q.x + c * w, y, q.z - s * w], t = (p) => [p[0], y + 0.52, p[2]]; W.beam(a, t(a), 0.016, 'white'); W.beam(b, t(b), 0.016, 'white'); W.beam(t(a), t(b), 0.016, 'white'); }
  { const p = g.pole, y = gy(p.x, p.z); W.beam([p.x, y, p.z], [p.x, y + 1.08, p.z], 0.019, 'white'); }
  // 審判の机(東側)と丸椅子、得点板、杖立て、とんぼ
  const jx = x + X + 1.5, jz = z - 1, y = gy(jx, jz); W.box(jx, y + 0.71, jz, 0.3, 0.02, 0.9, 0, 'plank', 1); for (const u of [-0.25, 0.25]) for (const v of [-0.8, 0.8]) W.beam([jx + u, y, jz + v], [jx + u, y + 0.7, jz + v], 0.016, 'tube'); W.box(jx, y + 0.74, jz + 0.35, 0.11, 0.012, 0.15, 0.2, 'white'); W.box(jx + 0.05, y + 0.78, jz - 0.4, 0.07, 0.05, 0.1, 0, 'band');
  for (const v of [-0.45, 0.45]) { const X1 = jx + 0.75, Z1 = jz + v; W.box(X1, y + 0.42, Z1, 0.17, 0.025, 0.17, 0, 'plank'); for (const a of [-0.13, 0.13]) for (const b of [-0.13, 0.13]) W.beam([X1 + a, y, Z1 + b], [X1 + a, y + 0.4, Z1 + b], 0.014, 'tube'); }
  const bz = jz + 2.6; for (const v of [-0.7, 0.7]) { W.beam([jx, y, bz + v], [jx, y + 1.75, bz + v], 0.03, 'plank'); } W.box(jx, y + 1.3, bz, 0.02, 0.42, 0.8, 0, 'band'); W.box(jx - 0.022, y + 1.52, bz, 0.006, 0.012, 0.74, 0, 'white'); for (let i = -2; i <= 2; i++) for (const k of [1.12, 1.35]) W.box(jx - 0.024, y + k, bz + i * 0.3, 0.006, 0.085, 0.11, 0, i % 2 ? 'white' : 'ply');
  put('bench', x + X + 1.4, z + 5, -1.57); put('bench', x + X + 1.4, z - 4.2, -1.57); out.goal_gate = []; // 小さすぎた門(幅0.22m)はこの門に替える
}

/** 跳び台(activities.json の stunts)の助走と着地の道すじから、木や箱などを退ける */
export function clearStunts(list, out) { let n = 0; for (const j of list) { const s = Math.sin(j.h), c = Math.cos(j.h); for (const id of ['crate', 'melon_box', 'daikon', 'tire', 'planter', 'broadleaf_a', 'broadleaf_b', 'momiji', 'shrub_a', 'shrub_b', 'bush', 'flower_a', 'flower_b', 'wild_a', 'wild_b', 'fern', 'susuki']) if (out[id]) out[id] = out[id].filter((a) => { const dx = a[0] - j.x, dz = a[2] - j.z, u = dx * c - dz * s, v = dx * s + dz * c, bad = Math.abs(u) < 2.2 && v > -13 && v < 9; if (bad) n++; return !bad; }); } console.log('跳び台の道すじから退けた物', n); }

/** 舗装や道に囲まれた小さな「森の地面」をなくす(落ち葉の敷物が道の上に出るのを防ぐ) */
export function dropForestScraps(SF, SURF, N, out, cell) { const seen = new Uint8Array(N * N), D = [1, -1, N, -N], paved = new Set([SURF.asphalt, SURF.concrete, SURF.gravel]), hitC = new Set(); let n = 0; for (let k = N; k < N * (N - 1); k++) { if (seen[k] || SF[k] !== SURF.forest) continue; const q = [k]; seen[k] = 1; let e = 0, con = 0; for (let h = 0; h < q.length; h++) for (const d of D) { const m = q[h] + d; if (m < 0 || m >= N * N) continue; if (SF[m] === SURF.forest) { if (!seen[m]) { seen[m] = 1; q.push(m); } } else if (paved.has(SF[m])) { e++; if (SF[m] === SURF.concrete) con++; } } if (q.length <= 60 && e > q.length * 0.4) { n++; for (const m of q) { SF[m] = con > 5 ? SURF.concrete : SURF.grass; if (con > 5) hitC.add(m); } } } for (const id of ['fern', 'shrub_a', 'shrub_b', 'bush', 'wild_a', 'wild_b', 'susuki']) if (out[id]) out[id] = out[id].filter((a) => !hitC.has(cell(a[0], a[2]))); console.log('道の間の小さな森の地面をなくした', n); }
