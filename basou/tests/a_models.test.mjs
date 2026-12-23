// 造形レーン: GLBの中身が契約(§9)どおりかを直接調べる
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
const R = path.resolve(import.meta.dirname, '..'), G = {};
const glb = (g) => (G[g] ||= (() => { const b = fs.readFileSync(`${R}/assets/world/${g}.glb`), n = b.readUInt32LE(12); return { j: JSON.parse(b.subarray(20, 20 + n)), gz: zlib.gzipSync(b, { level: 9 }).length }; })());
const roots = (g) => { const { j } = glb(g); return Object.fromEntries(j.scenes[0].nodes.map((i) => [j.nodes[i].name, j.nodes[i]])); };
const kids = (g, id) => { const { j } = glb(g), o = []; const w = (n) => { for (const c of n.children || []) { o.push(j.nodes[c]); w(j.nodes[c]); } }; w(roots(g)[id]); return o; };
const tris = (g, id, lod) => { const { j } = glb(g); let t = 0; const w = (n, l) => { l = l || /LOD1/.test(n.name || ''); if (n.mesh != null && !/^COLM?_/.test(n.name || '') && l === lod) for (const p of j.meshes[n.mesh].primitives) t += j.accessors[p.indices].count / 3; if (!/^COLM?_/.test(n.name || '')) for (const c of n.children || []) w(j.nodes[c], l); }; w(roots(g)[id], false); return t; };
const IDS = {
  buildings: 'house_a house_b house_c house_d house_e house_f kura house_ume house_kiyo villa koban store ja_market clinic pawn station shrine_hall torii school grandstand bathhouse garage gasstand shed greenhouse warehouse shop_a shop_b stall yagura',
  vehicles: 'seniorcar seniorcar_mod bicycle scooter keitora keivan sedan tractor combine patrol garbage bus bulldozer sports horse train',
  props: 'denchu curve_mirror jihanki post gomi_net gomi_bag jizo bench busstop signboard guardrail fence blockwall bamboo_pole laundry kakashi mujin bonsai planter bucket crate melon_box tire cone barricade drum lpgas lantern saisen bell goal_gate rail crossing bridge_rail haystack scarecrow_net kairanban cane umbrella daikon kuwa dentures airgun shotgun rocket geta soup tv zabuton kotatsu chabudai tansu butsudan vase painting goldbar safe tea_set taiko chochin',
  nature: 'sugi matsu broadleaf_a broadleaf_b sakura take bush hedge grass_tuft rice susuki flower_a flower_b cabbage daikon_plant negi rock_a rock_b persimmon',
};
for (const g in IDS) test(`${g}: 全モデルIDがある`, () => { const r = roots(g); for (const id of IDS[g].split(' ')) assert.ok(r[id], id); });
test('nature: 全種に _LOD1', () => { const r = roots('nature'); for (const id of IDS.nature.split(' ')) assert.ok(r[id + '_LOD1'], id); });
test('4群の合計が3.6MB(gzip)以内・素材30以下', () => { const t = Object.keys(IDS).reduce((a, g) => a + glb(g).gz, 0); assert.ok(t <= 3.6e6, `${t}`); const m = new Set(Object.keys(IDS).flatMap((g) => glb(g).j.materials.map((x) => x.name))); assert.ok(m.size <= 30, [...m].join()); });
test('圧縮は meshopt+WebP のみ', () => { for (const g in IDS) { const e = glb(g).j.extensionsUsed; assert.ok(!e.some((x) => /draco|basisu/.test(x)), e.join()); assert.ok(e.includes('EXT_meshopt_compression')); } });
test('三角形数', () => { /* bell は村に1つだけの寺の鐘なので 2000、別荘も1棟だけなので遠景 1400 まで許す */ const lim = { vehicles: [9000, 900], props: [1200, 900], nature: [2500, 2500] }; for (const g in lim) for (const id of IDS[g].split(' ')) { const a = tris(g, id, false), b = tris(g, id, true); assert.ok(a <= (id === 'bell' ? 2000 : lim[g][0]), `${id} ${a}`); assert.ok(b <= lim[g][1], `${id} LOD1 ${b}`); } for (const id of IDS.buildings.split(' ')) assert.ok(tris('buildings', id, true) <= (id === 'villa' ? 1400 : 900), `${id} LOD1 ${tris('buildings', id, true)}`); });
test('乗り物: 車輪・座席・灯火・衝突・LOD1', () => {
  for (const id of IDS.vehicles.split(' ')) { const n = kids('vehicles', id).map((x) => x.name); assert.ok(n.includes('SEAT_0'), id); assert.ok(n.includes('LOD1'), id); assert.ok(n.some((x) => /^COL_/.test(x)), id);
    if (id === 'horse') { for (const l of ['FL', 'FR', 'RL', 'RR']) assert.ok(n.includes('LEG_' + l)); continue; } assert.ok(n.some((x) => /^LIGHT_HEAD/.test(x)), id); if (/^(train|combine|bulldozer)$/.test(id)) continue;
    for (const w of /bicycle|scooter/.test(id) ? ['F', 'R'] : ['FL', 'FR', 'RL', 'RR']) assert.ok(n.includes('WHEEL_' + w), `${id} ${w}`); assert.ok(n.includes('STEER'), id); }
  assert.ok(kids('vehicles', 'patrol').some((x) => x.name === 'SIREN'));
});
test('車輪ノードの原点は軸の高さ・左前は+X前方', () => { for (const id of ['keitora', 'sedan', 'patrol', 'seniorcar']) { const n = kids('vehicles', id).find((x) => x.name === 'WHEEL_FL'); assert.ok(n.translation[0] > 0 && n.translation[2] > 0 && n.translation[1] > 0.1, id + n.translation); } });
test('data/models.json とGLBが一致', () => { const M = JSON.parse(fs.readFileSync(R + '/data/models.json')); for (const g in IDS) for (const id of IDS[g].split(' ')) assert.equal(M[id]?.file, g, id); });
