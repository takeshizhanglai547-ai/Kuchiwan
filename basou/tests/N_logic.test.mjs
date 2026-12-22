import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { RoadNav, NavGrid, Track, offsetPolyline, smoothPolyline, walkRoute, resolvePlace, slotAt } from '../src/npc/nav.js';
import { WantedCore, witnessDecision, Report, CrimeDedup, THRESH, levelOf } from '../src/npc/wanted_core.js';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const roads = J('roads.json'), pois = J('pois.json').pois, npcs = J('npcs.json');

test('道路網は全部つながっている', () => {
  const n = new RoadNav(roads), seen = new Set([0]), q = [n.nodes[0]];
  while (q.length) { const u = q.pop(); for (const e of u.edges) for (const v of [e.a, e.b]) if (!seen.has(v.id)) { seen.add(v.id); q.push(v); } }
  assert.equal(seen.size, n.nodes.length); assert.ok(n.edges.length >= 18);
});
test('world.json の細かい中心線でもつながる', { skip: !fs.existsSync(new URL('../data/world.json', import.meta.url)) }, () => {
  const w = J('world.json'), n = new RoadNav({ roads: w.roads }), seen = new Set([0]), q = [n.nodes[0]]; while (q.length) { const u = q.pop(); for (const e of u.edges) for (const v of [e.a, e.b]) if (!seen.has(v.id)) { seen.add(v.id); q.push(v); } }
  assert.equal(seen.size, n.nodes.length, 'islands: ' + n.nodes.filter((x) => !seen.has(x.id)).map((x) => [x.x | 0, x.z | 0, x.edges[0].road])); for (const a of pois) for (const b of pois) if (a !== b) assert.ok(n.route(a.x, a.z, b.x, b.z).length);
  assert.ok(n.nodes.some((x) => Math.hypot(x.x - 25, x.z + 40) < 3 && x.edges.length === 4), '県道×村道の十字路');
});
test('全拠点間に経路がある', () => {
  const n = new RoadNav(roads);
  for (const a of pois) for (const b of pois) { if (a === b) continue; const r = n.route(a.x, a.z, b.x, b.z); assert.ok(r.length >= 1, a.id + '→' + b.id); for (let i = 1; i < r.length; i++) assert.ok(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) < 260); }
});
test('経路は最短に近い（県道→店）', () => { const n = new RoadNav(roads), t = new Track(n.route(25, 0, 62, -40)); assert.ok(t.len > 60 && t.len < 95, String(t.len)); });
test('左側通行: 南向きは東(+x)側', () => { const o = offsetPolyline([[0, 0], [0, 10]], 1.5); assert.ok(Math.abs(o[0][0] - 1.5) < 1e-6); });
test('角丸めは端点を保つ', () => { const s = smoothPolyline([[0, 0], [0, 20], [20, 20]], 5); assert.deepEqual(s[0], [0, 0]); assert.deepEqual(s.at(-1), [20, 20]); assert.ok(s.length > 5); });
test('グリッドA*は壁を避ける', () => {
  const g = new NavGrid((x, z) => Math.abs(z) < 1 && Math.abs(x) < 20), p = g.path(0, -8, 0, 8); assert.ok(p);
  for (let i = 1; i < p.length; i++) assert.ok(g.clear(...p[i - 1], ...p[i])); assert.ok(Math.max(...p.map((q) => Math.abs(q[0]))) >= 19);
});
test('囲まれた場所へは null', () => { const g = new NavGrid((x, z) => Math.hypot(x, z) > 20 && Math.hypot(x, z) < 23); assert.equal(g.path(0, 0, 40, 0), null); });
test('walkRoute は遠くまで届く', () => { const n = new RoadNav(roads), g = new NavGrid(() => false); const r = walkRoute(n, g, -60, 42, 40, 238); assert.ok(r.length > 4); assert.ok(Math.hypot(r.at(-1)[0] - 40, r.at(-1)[1] - 238) < 2); });
test('住民の時刻表と行き先が妥当', () => {
  assert.ok(npcs.villagers.length >= 24);
  for (const v of npcs.villagers) { let h = -1; for (const s of v.routine) { assert.ok(s[0] > h, v.id); h = s[0]; const p = resolvePlace(s[2], pois); assert.ok(p && Math.abs(p.x) < 500 && Math.abs(p.z) < 500, v.id); } assert.ok(slotAt(v.routine, 2)); }
  const all = Object.values(npcs.lines).flat(); assert.ok(all.length >= 150, String(all.length)); assert.equal(new Set(all).size, all.length);
});
test('手配度: 通報で上がり、一度に最大2段', () => { const w = new WantedCore(); w.report(1, 0, 0); assert.equal(w.level, 1); w.clear(); w.add(500, 0, 0); assert.equal(w.level, 2); });
test('手配度は見られている間は下がらず、見失うと消える', () => {
  const w = new WantedCore(); w.set(3, 0, 0); for (let i = 0; i < 6000; i++) w.tick(1 / 60, true, 5, 5, 0); assert.equal(w.level, 3);
  let r, t = 0; while ((r = w.tick(1 / 60, false, 5, 5, 0)) !== 'lost' && t < 100) t += 1 / 60; assert.ok(t > 15 && t < 30); assert.equal(w.level, 0);
});
test('隠れると早く逃げ切れる', () => { const run = (h) => { const w = new WantedCore(); w.set(4, 0, 0); let t = 0; while (w.tick(0.1, false, 0, 0, h) !== 'lost') t += 0.1; return t; }; assert.ok(run(1) < run(0) * 0.6); });
test('逮捕ゲージ: 走って逃げれば捕まりにくい', () => { const w = new WantedCore(); w.set(1); let t = 0; while (!w.arrestTick(0.05, 1, 0, false)) t += 0.05; let u = 0; w.arrestT = 0; while (!w.arrestTick(0.05, 1, 6, false) && u < 60) u += 0.05; assert.ok(u > t * 2); w.arrestT = 0; for (let i = 0; i < 200; i++) assert.ok(!w.arrestTick(0.05, 3, 0, true)); });
test('目撃者: 電話好きは通報、臆病は逃げる、横綱は戦う', () => {
  const tally = (tr, c, d) => { const o = {}; for (let i = 0; i < 100; i++) { const k = witnessDecision(tr, c, d, i / 100); o[k] = (o[k] || 0) + 1; } return o; };
  assert.ok(tally({ phone: .98, brave: .2 }, { severity: 3 }, 15).report > 70); assert.ok(!tally({ phone: 0, brave: 0 }, { severity: 3 }, 15).report); assert.ok(tally({ strong: 1, brave: .98 }, { severity: 2 }, 8).fight > 40);
});
test('通報は途中で止められる', () => { const r = new Report().start(2, 0, 0); r.tick(1); assert.ok(r.progress > 0); r.stop(); for (let i = 0; i < 20; i++) assert.equal(r.tick(1), false); });
test('crime重複除去', () => { const d = new CrimeDedup(), c = { type: 'assault', pos: { x: 0, z: 0 } }; assert.ok(d.ok(c, 0)); assert.ok(!d.ok(c, 0.2)); assert.ok(d.ok(c, 1)); });
test('しきい値は単調', () => { for (let i = 1; i < 6; i++) { assert.ok(THRESH[i] > THRESH[i - 1]); assert.equal(levelOf(THRESH[i]), i); } });
test('掛け合いは一巡するまで繰り返さない', async () => {
  const { Lines } = await import('../src/npc/lines.js'); let k = 0; const l = new Lines(npcs, { next: () => (k = (k * 16807 + 11) % 2147483647) / 2147483647 }), s = new Set(); assert.ok(npcs.duets.length >= 20);
  for (const d of npcs.duets) { assert.ok(d.length >= 2 && d.length <= 5); for (const t of d) assert.ok(t.length <= 32, t); } for (let i = 0; i < 12; i++) { const d = l.duet(npcs.duets); if (d) { assert.ok(!s.has(d)); s.add(d); } } assert.ok(s.size >= 8);
});
test('小芝居の配置が妥当（家の近くと中心に十分いる）', async () => {
  const { ACTS } = await import('../src/npc/npc.js').catch(() => ({ ACTS: null })), S = npcs.ambient.scenes, at = (x, z, r, h) => S.filter((s) => Math.hypot(s.at[0] - x, s.at[1] - z) < r && h >= s.h[0] && h < s.h[1]).reduce((n, s) => n + s.cast.length, 0);
  assert.equal(new Set(S.map((s) => s.id)).size, S.length); for (const s of S) for (const c of s.cast) { assert.equal(c.length, 4); if (ACTS) assert.ok(ACTS[c[1]], c[1]); }
  assert.ok(at(-52, 46, 40, 9) >= 6, 'home'); assert.ok(at(30, -42, 50, 10) >= 8, 'centre');
});
