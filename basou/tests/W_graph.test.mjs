// 道路網: 交差に節点があるか、経路が不当に遠回りしないか
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { roadGraph, crossings } from '../src/world/graph.js';
const w = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url))), g = roadGraph(w.roads), len = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);
test('節点のない交差は0件（全辺の総当たり）', () => {
  const bad = []; for (let i = 0; i < g.edges.length; i++) for (let j = i + 1; j < g.edges.length; j++) { const a = g.edges[i], b = g.edges[j]; for (const c of crossings([{ pts: a.raw }, { pts: b.raw }])) { const near = [a.a, a.b].some((n) => (n === b.a || n === b.b) && Math.hypot(g.nodes[n].x - c.x, g.nodes[n].z - c.z) < 5); if (!near) bad.push([a.road, b.road, +c.x.toFixed(1), +c.z.toFixed(1)]); } } assert.deepEqual(bad, []);
});
test('中央の四つ角 (25,-40) は4方向につながる節点', () => { const n = g.nodes.filter((q) => Math.hypot(q.x - 25, q.z + 40) < 6); assert.equal(n.length, 1); assert.equal(n[0].links.length, 4); });
test('上下に離れた交差は切らない', () => { const R = [{ pts: [[-9, 6, 0], [0, 6, 0], [9, 6, 0]] }, { pts: [[0.5, 0, -9], [0.5, 0, 1], [0.5, 0, 9]] }]; assert.equal(crossings(R).length, 0); assert.equal(roadGraph(R).edges.length, 2); R[0].pts.forEach((p) => { p[1] = 0; }); assert.equal(crossings(R).length, 1); assert.equal(roadGraph(R).edges.length, 4); });
test('経路の長さ: 拠点どうしが遠回りにならない', () => {
  const P = (id) => { const p = w.plots.find((q) => q.id === id); assert.ok(p, id); return p.gate || [p.x, p.z]; };
  // 上限は「四つ角 (25,-40) を通って道なりに行く長さ」に余裕を足した値（節点が無かったときは 199〜345m）
  for (const [a, b, max] of [['store', 'koban', 90], ['store', 'pawn', 120], ['store', 'gasstand', 180], ['store', 'ja', 150], ['clinic', 'gasstand', 215]]) { const A = P(a), B = P(b), L = len(g.path(...A, ...B)); assert.ok(L <= max, `${a}→${b} ${L.toFixed(1)}m`); }
  for (const [ax, az, m] of [[62, -39, 45], [40, -39, 22]]) { const L = len(g.path(ax, az, 25, -40)); assert.ok(L < m, `${ax},${az} ${L.toFixed(1)}m`); }
  assert.ok(g.edges.every((e) => e.length > 0.5)); const seen = new Set([0]), st = [0]; while (st.length) for (const id of g.nodes[st.pop()].links) { const e = g.edges[id]; for (const n of [e.a, e.b]) if (!seen.has(n)) { seen.add(n); st.push(n); } } assert.equal(seen.size, g.nodes.length, '孤立した道');
});
