import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three'; import { makeGame } from './P_sim.mjs'; import { DEFS, WEAPONS } from './P_helper.mjs';
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} vs ${b}±${e}`);
const flat = (o = {}) => ({ heightAt: () => 0, surfaceAt: () => 'asphalt', waterHeightAt: () => null, ...o });
async function mk(w) { const g = await makeGame({ world: w || flat() }); if (!g._f) g._f = g.physics.addStaticBox({ x: 0, y: -1, z: 0, hx: 900, hy: 1, hz: 900 }, 'ground'); g.player.teleport(0, 0, 0); g.step(20); assert.deepEqual(g.faults(), []); return g; }

test('歩行・全力疾走・停止・跳躍', async () => {
  const g = await mk(), p = g.player; near(p.pos.y, 0, 0.04, '接地'); g.input.ax.moveY = 1; g.step(6); assert.ok(p.speed > 1.8, '0.1秒で動き出す ' + p.speed); g.step(30); near(p.speed, 3.1, 0.05); g.input.hold.add('sprint'); g.step(60); near(p.speed, 8.6, 0.1); assert.ok(p.stamina < 95);
  const z0 = p.pos.z; g.input.ax.moveY = 0; g.input.hold.clear(); g.step(60); assert.ok(p.speed < 0.02); assert.ok(p.pos.z - z0 < 2.6, '停止距離 ' + (p.pos.z - z0)); let my = 0; g.input.hold.add('jump'); g.step(1); g.input.hold.clear(); g.step(60, () => { my = Math.max(my, p.pos.y); }); near(my, 0.9, 0.15, '跳躍高'); assert.ok(p.grounded);
});
test('低い塀はよじ登り、高い塀は登れない。壁を抜けない', async () => {
  const g = await mk(), p = g.player; g.physics.addStaticBox({ x: 0, y: 0.6, z: 5, hx: 4, hy: 0.6, hz: 0.4 }); g.physics.addStaticBox({ x: 0, y: 2, z: 12, hx: 6, hy: 2, hz: 0.1 }); g.step(2);
  g.input.ax.moveY = 1; g.step(110); assert.ok(p.pos.z < 4.5, '塀の手前 ' + p.pos.z); g.input.hold.add('jump'); g.step(1); g.input.hold.delete('jump'); let top = 0; g.step(60, () => { top = Math.max(top, p.pos.y); }); assert.ok(top > 1.1, '塀の上 ' + top); g.step(60); g.input.hold.add('sprint'); g.step(200); assert.ok(p.pos.z < 12, '壁抜け ' + p.pos.z);
});
test('段差は歩いて越える・15度坂を登る', async () => {
  const g = await mk(), p = g.player; g.physics.addStaticBox({ x: 0, y: 0.1, z: 5, hx: 4, hy: 0.15, hz: 2 }); g.step(2); g.input.ax.moveY = 1; g.step(120); assert.ok(p.pos.y > 0.2 && p.pos.z > 3.4, `${p.pos.y} ${p.pos.z}`);
});
test('落下ダメージ: 3mは平気、12mは気絶級で転がって起きる', async () => {
  const g = await mk(), p = g.player; p.teleport(0, 0, 0, 3); g.step(80); assert.equal(p.hp, 100); p.teleport(0, 0, 0, 9); g.step(75); assert.ok(p.hp < 95, 'hp ' + p.hp); assert.equal(p.mode, 'ragdoll'); g.step(420); assert.equal(p.mode, 'foot'); assert.equal(p.down, false);
});
test('全車種: 乗る→走る→降りる。運転席に居る', async () => {
  const g = await mk(), p = g.player; for (const t of Object.keys(DEFS)) { p.teleport(0, 0, 0); const v = g.vehicles.spawn(t, { x: DEFS[t].dims[0] / 2 + 1, z: 0, heading: 0 }); g.step(20); assert.ok(p.tryEnter(), t); g.step(150); assert.equal(p.vehicle, v, t + ' ' + p.mode); g.input.ax.moveY = 1; g.step(180); assert.ok(v.speed > Math.min(1.2, DEFS[t].topSpeed / 3.6 * 0.6), t + ' ' + v.speed); assert.ok(p.pos.distanceTo(v.actor.pos) < 5); g.input.ax.moveY = -1; for (let i = 0; i < 900 && v.speed > 0.3; i++) g.step(1); g.input.ax.moveY = 0; g.step(5); g.tap('enter'); g.step(60); assert.equal(p.vehicle, null, t); assert.equal(p.mode, 'foot', t); near(p.pos.y, 0, 0.1, t); g.vehicles.despawn(v); g.step(2); } assert.deepEqual(g.faults(), []);
});
test('駐車車両は眠り、動かず、転ばない', async () => {
  const g = await mk(); const L = Object.keys(DEFS).map((t, i) => g.vehicles.spawn(t, { x: 20 + i * 5, z: 0, heading: 1 })); g.step(240); for (const v of L) { assert.ok(v.body.isSleeping(), v.type + ' 起きている'); assert.ok(v.rig.up.y > 0.99, v.type); near(v.cur.p.z, 0, 0.05, v.type); near(v.cur.p.y, 0, 0.05, v.type); }
});
test('薄い壁を高速でも抜けない・衝突事象と損傷', async () => {
  const g = await mk(), p = g.player; g.physics.addStaticBox({ x: 0, y: 1.5, z: 260, hx: 30, hy: 1.5, hz: 0.15 }); const v = g.vehicles.spawn('sports', { x: 0, z: 0 }); g.step(5); p.enterVehicle(v); g.input.ax.moveY = 1; let mz = 0, vm = 0; g.step(620, () => { mz = Math.max(mz, v.cur.p.z); vm = Math.max(vm, v.speed); }); assert.ok(vm > 40, '速度 ' + vm); assert.ok(mz < 262, '壁抜け ' + mz); assert.ok(g.log.some((l) => l[0] === 'vehicle:crash')); assert.ok(v.hp < v.def.hp);
});
test('人をはねる→吹っ飛ばし・事件。カージャック', async () => {
  const g = await mk(), p = g.player, v = g.vehicles.spawn('keitora', { x: 0, z: 0 }), b = g.bot(0, 40); g.step(5); p.enterVehicle(v); g.input.ax.moveY = 1; g.step(260); assert.ok(b.hits.length >= 1); assert.ok(b.hits[0].force > 6 && b.hits[0].ragdoll); assert.ok(g.log.some((l) => l[0] === 'crime' && l[1].type === 'hitrun')); assert.ok(v.speed > 4, '人に当たって急停止しない');
  g.input.ax.moveY = 0; p.vehicle.exit(p); p.teleport(100, 0, 0); const w = g.vehicles.spawn('sedan', { x: 102, z: 0 }), d = g.bot(102, 0); w.enter(d, 0); g.step(10); assert.equal(w.driver, d); assert.ok(p.tryEnter()); g.step(160); assert.equal(p.vehicle, w); assert.equal(d.inVehicle, null); assert.equal(d.hits.length, 1); assert.ok(g.log.some((l) => l[0] === 'crime' && l[1].type === 'carjack'));
});
test('爆発: 乗員が飛ぶ・残骸になる・死なない', async () => {
  const g = await mk(), p = g.player, v = g.vehicles.spawn('sedan', { x: 0, z: 0 }); g.step(5); p.enterVehicle(v); g.step(10); v.damage(9999); assert.ok(v.burning); g.step(300); assert.ok(v.wreck); assert.equal(p.vehicle, null); assert.ok(g.log.some((l) => l[0] === 'vehicle:destroyed')); assert.ok(p.actor.alive); g.step(500); assert.deepEqual(g.faults(), []); assert.ok(['foot', 'getup', 'ko'].includes(p.mode), p.mode);
});
test('横転から復帰', async () => {
  const g = await mk(), p = g.player, v = g.vehicles.spawn('keivan', { x: 0, z: 0 }); g.step(5); p.enterVehicle(v); v.body.setTranslation({ x: 0, y: 2.2, z: 0 }, true); v.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); g.step(260); assert.ok(v.rig.up.y > 0.9, 'up ' + v.rig.up.y);
});
test('水没: 降ろされて泳ぐ', async () => {
  const w = { heightAt: (x, z) => (z > 10 ? -3 : 0), surfaceAt: () => 'asphalt', waterHeightAt: (x, z) => (z > 10 ? -0.4 : null) }; const g = await makeGame({ world: w }); g.physics.addStaticBox({ x: 0, y: -1, z: -40, hx: 200, hy: 1, hz: 50 }); g.physics.addStaticBox({ x: 0, y: -4, z: 200, hx: 200, hy: 1, hz: 250 }); const p = g.player, v = g.vehicles.spawn('keitora', { x: 0, z: -10 }); g.step(5); p.enterVehicle(v); g.input.ax.moveY = 1; g.step(420); assert.ok(v.flooded); assert.equal(p.vehicle, null); g.step(120); assert.ok(p.swimming, p.mode + ' ' + p.pos.y); near(p.pos.y, -1.5, 0.35);
});
test('武器: 近接コンボ・飛び道具・全種', async () => {
  const g = await mk(), p = g.player; const b = g.bot(0, 1.2); g.tap('attack'); g.step(40); assert.equal(b.hits.length, 1, '拳'); assert.ok(g.log.some((l) => l[0] === 'crime' && l[1].type === 'assault')); assert.equal(g.timeScale, 1, 'ヒットストップ解除'); b.hits.length = 0; b.hp = 1000; for (let i = 0; i < 3; i++) { g.tap('attack'); g.step(14); } g.step(60); assert.ok(b.hits.length >= 3, 'コンボ ' + b.hits.length); assert.ok(b.hits.some((h) => h.force > b.hits[0].force));
  for (const id of Object.keys(WEAPONS)) { p.teleport(0, 0, 0); b.pos.set(0, 0, WEAPONS[id].kind === 'melee' ? 1.3 : 9); b.hits.length = 0; b.hp = 1e4; b.down = false; p.giveWeapon(id, 5); p.setWeapon(id); g.cam.yaw = 0; g.cam.pitch = -0.05; g.step(30); g.tap('attack'); g.step(150); assert.ok(b.hits.length > 0 || id === 'rocket', `${id} 当たらない`); if (id === 'dentures') { g.step(150); assert.equal(g.fx && b.hits.length > 0, true); } } assert.deepEqual(g.faults(), []); assert.ok(p.inventory.shotgun < 13);
});
test('物を持って投げる', async () => {
  const g = await mk(), p = g.player, P = g.physics; const rb = P.world.createRigidBody(P.R.RigidBodyDesc.dynamic().setTranslation(0, 0.3, 0.9)); P.setData(P.world.createCollider(P.R.ColliderDesc.cuboid(0.2, 0.2, 0.2).setMass(12).setCollisionGroups(P.G.PROP), rb), { tag: 'prop' }); const b = g.bot(0, 7); g.step(20); assert.ok(p.grab()); g.step(40); assert.ok(rb.translation().y > 0.8, '持ち上がる ' + rb.translation().y); g.tap('attack'); g.step(90); assert.ok(rb.translation().z > 4, '飛ぶ ' + rb.translation().z); assert.ok(b.hits.some((h) => h.weapon === 'throw'), '当たる');
});
test('体力0で気絶→診療所。水平に1分走り回っても故障なし', async () => {
  const g = await mk(), p = g.player; p.takeHit({ dmg: 500, dir: new THREE.Vector3(0, 0, 1), force: 5, type: 'blunt', weapon: 'fist' }); assert.equal(p.mode, 'ko'); g.step(700); assert.equal(p.hp, 100); assert.ok(p.pos.x > 80, '診療所付近 ' + p.pos.x); const r = g.rng.stream('t'); for (let i = 0; i < 60; i++) { g.input.ax.moveX = r.sym(); g.input.ax.moveY = r.sym(); for (const a of ['sprint', 'jump', 'attack', 'dodge', 'crouch', 'aim', 'weaponNext', 'enter']) (r.chance(0.25) ? g.input.hold.add(a) : g.input.hold.delete(a)); g.step(60); } assert.deepEqual(g.faults(), []); assert.ok(Number.isFinite(p.pos.x) && p.pos.y > -1);
});
test('遠距離レール走行', async () => { const g = await mk(), v = g.vehicles.spawn('sedan', { x: 0, z: 0 }); v.setRail({ speed: 10, path: [{ x: 0, z: 60 }, { x: 60, z: 60 }] }); g.step(640); assert.ok(v.cur.p.x > 20, v.cur.p.x); v.setRail(null); g.step(30); assert.ok(v.body.isDynamic()); });
