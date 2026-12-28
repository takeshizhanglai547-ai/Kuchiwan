// 乗る馬: 膝下が腿の子で、走っても脚が離れず、蹄が滑らず埋まらないこと
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as T from 'three';
const R = new URL('../', import.meta.url);
for (const p of ['assets/world/vehicles.glb', 'assets/lo/vehicles.glb', 'assets/world/ue/vehicles.glb']) test('馬の骨の親子 ' + p, () => {
  const b = fs.readFileSync(new URL(p, R)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), root = j.nodes.find((n) => n.name === 'horse'); assert.ok(root);
  const kid = (n, name) => (n.children || []).map((c) => j.nodes[c]).find((c) => c.name === name);
  for (const k of ['FL', 'FR', 'RL', 'RR']) assert.ok(kid(kid(root, 'LEG_' + k), 'SHIN_' + k), k); assert.ok(kid(kid(root, 'NECK'), 'HEAD'));
});
test('馬の歩様: 並足・速足・駆け足・競馬', () => {
  const src = fs.readFileSync(new URL('src/player/vehicles.js', R), 'utf8'), i = src.indexOf('  _horse(dt) {'), j = src.indexOf('  _lamps() {'); assert.ok(i > 0 && j > i);
  const body = src.slice(i, j).trim().replace(/^_horse\(dt\)/, 'function _horse(dt)');
  const horse = new Function('THREE', 'clamp', 'damp', 'heightAt', 'roadLift', `const _a = new THREE.Vector3(), _q = new THREE.Quaternion(); return ${body}`)(T, (x, a, b) => Math.min(b, Math.max(a, x)), (a, b, k, d) => a + (b - a) * (1 - Math.exp(-k * d)), () => 0, () => 0);
  for (const v of [1.6, 4, 7.2, 11, 14.3, 17.5]) {
    const O = new T.Group(), M = new T.Group(), legs = [], P = new T.Vector3(), dt = 1 / 60; O.add(M);
    for (const [k, x, z, kx, ky, kz, hz] of [['FL', 0.17, 0.45, 0.006, -0.55, 0.02, 0.07], ['FR', -0.17, 0.45, -0.006, -0.55, 0.02, 0.07], ['RL', 0.175, -0.52, 0.015, -0.52, -0.215, 0.125], ['RR', -0.175, -0.52, -0.015, -0.52, -0.215, 0.125]]) {
      const n = new T.Group(), s = new T.Group(), h = []; n.position.set(x, 1.12, z); s.name = 'SHIN_' + k; s.position.set(kx, ky, kz); n.add(s); M.add(n);
      for (const dz of [-0.055, 0, 0.067]) { const q = new T.Object3D(); q.position.set(0, -1.12 - ky, hz + dz); s.add(q); h.push(q); } legs.push({ n, k, y: 1.12, q: n.quaternion.clone(), h });
    }
    // 競馬の馬は接地の計算を通らない(grounded=0)。それでも脚が動くこと
    const S = { speed: v, rail: {}, rig: { grounded: 0, airTime: 9 }, object: O, model: M, legN: legs, gait: 0, t: 0, game: {}, _horse: horse }; let low = 9, slip = [], swing = 0, g0 = 0;
    for (let t = 0; t < 420; t++) { O.position.z += v * dt; S._horse(dt); O.updateMatrixWorld(true); if (t < 120) { g0 = S.gait; continue; }
      for (const l of legs) { let y = 9; for (const h of l.h) y = Math.min(y, h.getWorldPosition(P).y); low = Math.min(low, y); swing = Math.max(swing, y); l.h[1].getWorldPosition(P); const on = y < 0.012; if (on && l.on) slip.push(Math.abs(P.z - l.pz) / dt); l.on = on; l.pz = P.z; } }
    slip.sort((a, b) => a - b); const mid = slip[slip.length >> 1]; assert.ok(low > -0.035, `${v}m/s 埋まり ${low}`); assert.ok(swing > 0.08, `${v}m/s 上がらない ${swing}`); assert.ok(mid < v * 0.12, `${v}m/s 滑り ${mid}`); assert.notEqual(g0, S.gait);
  }
});
