// 見た目の向き: 右へ切ったら前輪・ハンドルは右を向き、二輪は内側へ、四輪の車体は外側へ傾く
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three'; import { makeGame } from './P_sim.mjs';
for (const type of ['scooter', 'bicycle', 'keitora', 'sedan', 'seniorcar_mod', 'combine', 'tractor']) test(`右旋回の見た目 ${type}`, async () => {
  const g = await makeGame(), v = g.vehicles.spawn(type, { x: 0, z: 0, heading: 0 }); g.step(10); g.player.enterVehicle(v); g.step(200); g.input.ax.moveY = 1; g.step(120); g.input.ax.moveX = 0.7; for (let i = 0; i < 60; i++) { g.step(1); g.vehicles.frame(1, 1 / 60); }
  assert.ok(v.heading < -0.05, '右へ曲がる ' + v.heading); v.object.updateMatrixWorld(true); const right = new THREE.Vector3(-1, 0, 0).transformDirection(v.object.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(v.tilt.matrixWorld).dot(right);
  if (v.def.style === 'bike') assert.ok(up > 0.05, '内側へ傾く ' + up); else if (v.def.style === 'car') assert.ok(up < 0.001, '外側へ傾く ' + up);
  const f = v.wheelN.find((w) => (v.def.steer.rear ? /^R/ : /^F/).test(w.k)); if (f && !v.def.tank) { const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(f.n.getWorldQuaternion(new THREE.Quaternion())), ob = new THREE.Vector3(1, 0, 0).applyQuaternion(v.object.quaternion); const s = ax.x * ob.z - ax.z * ob.x; /* 車軸のヨー: 右向きなら負のy回転 */ const yaw = Math.asin(Math.max(-1, Math.min(1, ax.z * ob.x - ax.x * ob.z))); const right2 = yaw > 0; assert.ok(Math.abs(s) > 0.002, '切れ角なし'); assert.equal(right2, !v.def.steer.rear, `操舵輪の向き ${yaw}`); }
});
