// 立っている人と、停まっている車・建設現場の構造物が重ならないこと。塀の天端がそろっていること
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { HeightGrid } from '../src/world/geom.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const W = J('world.json'), N = J('npcs.json'), P = J('pois.json').pois, V0 = J('vehicles.json'), V = V0.vehicles || V0, hb = fs.readFileSync(path.join(ROOT, 'data/heightmap.bin')), H = HeightGrid.fromU16(new Uint16Array(hb.buffer.slice(hb.byteOffset, hb.byteOffset + hb.length)), W.heightmap.min, W.heightmap.max, W.heightmap.size, W.heightmap.cell);
const OUT = new Set(['indoor', 'sleep', 'bath', 'drivebus', 'drivegarbage']), at = (s) => { if (Array.isArray(s)) return s; const p = P.find((q) => q.id === s.poi), f = s.f ?? 8, e = s.s ?? 0, a = Math.sin(p.heading), c = Math.cos(p.heading); return [p.x + a * f + c * e, p.z + c * f - a * e]; };
const men = [...W.npcSpots.map((s) => [s.x, s.z, 'spot ' + s.kind]), ...N.ambient.scenes.flatMap((s) => s.cast.map((c) => [s.at[0] + c[2], s.at[1] + c[3], 'scene ' + s.id])), ...N.villagers.flatMap((v) => v.routine.filter((r) => !OUT.has(r[1])).map((r) => [...at(r[2]).slice(0, 2), v.id + ' ' + r[1]]))];
const inBox = (x, z, o, h, a, b) => { const s = Math.sin(h), c = Math.cos(h), dx = x - o[0], dz = z - o[1]; return Math.abs(dx * c - dz * s) < a && Math.abs(dx * s + dz * c) < b; };
test('人の立ち位置と駐車の車体の重なりが0件（体の半径0.35m）', () => {
  assert.ok(men.length > 500); const bad = []; for (const p of W.parking) for (const t of p.types) { const d = V[t]?.dims; if (d) for (const m of men) if (inBox(m[0], m[1], [p.x, p.z], p.heading, d[0] / 2 + 0.35, d[2] / 2 + 0.35)) bad.push(`${m[2]} ${m[0]},${m[1]} / ${t} ${p.owner || ''} ${p.x},${p.z}`); } assert.deepEqual(bad, []);
});
test('駐車どうしの重なりが0件', () => { const bad = []; W.parking.forEach((p, i) => W.parking.forEach((q, j) => { if (j > i && Math.hypot(p.x - q.x, p.z - q.z) < 1.1) bad.push([p.x, p.z, q.x, q.z]); })); assert.deepEqual(bad, []); });
test('建設現場・石畳・塀の基礎の当たりが、人と任務の置き場をふさがない', () => {
  const M = J('missions.json').missions.find((m) => m.id === 'm11'), c = P.find((p) => p.id === 'construction'), pts = men.slice(); const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.poi === 'construction' && (o.dx != null || o.dz != null) && o.up == null) pts.push([c.x + (o.dx || 0), c.z + (o.dz || 0), 'm11']); for (const k in o) walk(o[k]); }; walk(M);
  const bad = []; for (const [x, y, z, a, hy, b, ry, , s] of W.works.boxes) if (s) for (const m of pts) if (y + hy > H.at(m[0], m[1]) + 0.3 && y - hy < H.at(m[0], m[1]) + 1.6 && inBox(m[0], m[1], [x, z], ry, a + (m[2] === 'm11' ? 1.6 : 0.4), b + (m[2] === 'm11' ? 1.6 : 0.4))) bad.push([m, x, z]); assert.deepEqual(bad, []);
});
test('ようこその看板は入口の3枚以内。ブロック塀のとなり合う天端の差は1段か同じ', () => {
  assert.ok(W.instances.signboard.length >= 2 && W.instances.signboard.length <= 3); const L = W.instances.blockwall; let n = 0; const bad = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (Math.hypot(L[i][0] - L[j][0], L[i][2] - L[j][2]) < 2.55) { n++; if (Math.abs(L[i][1] - L[j][1]) > 0.62) bad.push([L[i], L[j]]); } assert.ok(n > 200); assert.deepEqual(bad, []);
});
test('神社の石段の下の地面は段より上へ出ず、一定の勾配', () => { const S = W.stairs, dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz); for (let t = 0; t <= 1; t += 0.05) for (const o of [-1.9, -1, 0, 1, 1.9]) { const y = S.ya + (S.yb - S.ya) * t, g = H.at(S.a[0] + dx * t + dz / L * o, S.a[1] + dz * t - dx / L * o); assert.ok(g < y + 0.06 && g > y - 0.2, `${t} ${o} ${g} ${y}`); } });

test('立っている人どうしは0.8m以上離れ、ゲートボール場に線と門がある', () => {
  const S = [...W.npcSpots.map((s) => [s.x, s.z, 'spot ' + s.kind]), ...N.ambient.scenes.flatMap((s) => s.cast.map((c) => [s.at[0] + c[2], s.at[1] + c[3], 'scene ' + s.id, s.h?.join()]))], bad = []; S.forEach((p, i) => { for (let j = 0; j < i; j++) { const q = S[j]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.8) bad.push([p, q]); } }); assert.deepEqual(bad, []);
  const g = J('activities.json').gateball, near = W.works.beams.filter((b) => Math.hypot(b[0] - g.x, b[2] - g.z) < 9); assert.ok(near.length >= 10); assert.ok(W.works.boxes.filter((b) => Math.abs(b[0] - g.x) < 9 && Math.abs(b[2] - g.z) < 8).length > 30);
});
test('跳び台(学校橋・見晴らし坂)と m11 の重機の置き場は、道や三角の置物をふさがない', () => {
  for (const j of J('activities.json').stunts.filter((q) => q.id === 'j1' || q.id === 'j5')) for (const r of W.roads) for (const p of r.pts) for (const v of [0, -2.3, -4.6]) assert.ok(Math.hypot(p[0] - j.x - Math.sin(j.h) * v, p[2] - j.z - Math.cos(j.h) * v) > r.width / 2 + 1.25, `${j.id} ${r.id}`);
  const c = P.find((p) => p.id === 'construction'), d = V.bulldozer.dims; for (const [dx, dz, h] of [[14, -14, 0.4], [-12, -18, 1.2], [-16, 14, 2.4], [12, 18, -1]]) for (const id of ['cone', 'barricade', 'drum', 'tire', 'crate']) for (const a of W.instances[id] || []) assert.ok(!inBox(a[0], a[2], [c.x + dx, c.z + dz], h, d[0] / 2 + 0.2, d[2] / 2 + 0.2), `${id} ${a}`);
});
