// 実ブラウザで世界の機能を通しで確認: tools/heavy.sh node tests/bots/W_world_bot.mjs [quality]
import { open } from '../../tools/shoot.mjs';
const q = process.argv[2] || 'low', s = await open({ w: 640, h: 360, quality: q }); let bad = 0;
const r = await s.page.evaluate(async () => {
  const bs = window.__bs, g = window.__bs.game, W = g.world, o = {}, ev = []; g.events.on('prop:break', (e) => ev.push(e.id + ':' + e.kind)); const cr = []; g.events.on('crossing', (e) => cr.push(e.on)); const crime = []; g.events.on('crime', (e) => crime.push(e.type + e.severity));
  const V = (x, y, z) => ({ x, y, z }); const store = W.interiors.find((i) => i.id === 'store'), ume = W.interiors.find((i) => i.model === 'house_ume');
  o.interiors = W.interiors.map((i) => i.id); o.inStore = !!W.isIndoors({ x: store.x, y: store.y0 + 1.2, z: store.z }); o.outside = !!W.isIndoors({ x: store.x + 30, y: store.y0 + 1.2, z: store.z });
  const d = W.doors.find((k) => k.it.id === 'store' && k.name === 'front'); const h = store.heading, f = { x: Math.sin(h), z: Math.cos(h) }; const ray = () => { const k = g.physics.raycast(V(d.pos.x + f.x * 1.2, d.pos.y + 1, d.pos.z + f.z * 1.2), V(-f.x, 0, -f.z), 2.2, {}); return k && k.tag; };
  bs.step(1); o.rayClosed = ray(); W.inst.toggleDoor(d, true); bs.step(60); o.rayOpen = ray(); o.doorOpen = d.open; W.inst.toggleDoor(d, false); bs.step(60); o.rayReclosed = ray();
  const gl = W.breakables.find((b) => b.part && b.it.id === 'store' && b.kind === 'glass'); o.glass = W.breakAt(V(gl.x, gl.it.y + gl.part.box.getCenter(gl.part.box.min.clone()).y, gl.z), 0.6, 6, g.player.actor);
  const find = (id) => W.breakables.find((b) => b.it.id === id && !b.dead); const hit = (id, F) => { const b = find(id); return b ? W.breakAt(V(b.it.x, b.it.y + 0.4, b.it.z), 0.6, F, g.player.actor) : -1; };
  o.crate = hit('crate', 5); o.jihankiWeak = hit('jihanki', 3); o.jihanki = hit('jihanki', 14); o.fence = hit('fence', 9); o.wall = hit('blockwall', 30); bs.step(90); o.dyn = W.dynamicProps.length; o.ev = ev; o.crime = crime;
  const jz = g.data.world.instances.jizo[0]; o.jizo = W.breakAt(V(jz[0], jz[1] + 0.4, jz[2]), 0.3, 99, g.player.actor);
  const P = W.roadGraph.path(-52, 46, 40, 235); o.path = P.length; let pl = 0; for (let i = 1; i < P.length; i++) pl += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); o.pathLen = Math.round(pl); o.nearest = W.roadGraph.nearest(-52, 46).dist.toFixed(1);
  const sp = W.spawnPointNear(0, 0, 20, 90); o.sp = sp && [sp.x | 0, sp.z | 0, W.surfaceAt(sp.x, sp.z)];
  const rv = g.data.world.river.pts[60]; o.river = [W.waterHeightAt(rv[0], rv[1]), W.surfaceAt(rv[0], rv[1])]; o.spawns = Object.keys(W.spawns).length; void ume;
  const T = W.train, x0 = T.pos.x; bs.step(60 * 22); o.train = [x0 | 0, T.pos.x | 0, T.speed.toFixed(1)]; o.cross = cr; bs.render(); o.state = bs.state(); return o;
});
const ok = (n, c) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n); };
console.log(JSON.stringify(r)); ok('屋内判定', r.inStore && !r.outside); ok('扉', r.rayClosed === 'door' && r.rayOpen !== 'door' && r.rayReclosed === 'door'); ok('ガラス', r.glass > 0); ok('小物が飛ぶ', r.crate > 0 && r.dyn > 0); ok('自販機は弱い力で壊れない', r.jihankiWeak === 0 && r.jihanki > 0); ok('塀', r.fence !== 0 && r.wall > 0); ok('地蔵は壊れない', r.jizo === 0); ok('経路', r.path > 5 && r.pathLen > 190 && r.pathLen < 600); ok('出現点', !!r.sp); ok('川', r.river[0] != null); ok('列車', r.train[0] !== r.train[1]); ok('故障なし', !r.state.faulted.includes('world') && !r.state.faulted.includes('sky') && !r.state.faulted.includes('render'));
console.log('ERR', [...new Set(s.errors)].slice(0, 8).join('\n').slice(0, 2500)); await s.close(); process.exit(bad ? 1 : 0);
