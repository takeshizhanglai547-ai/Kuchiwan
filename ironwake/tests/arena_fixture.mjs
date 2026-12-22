// tests/arena_fixture.mjs — loads the static colliders + markers of assets/arena/arena.glb into a
// Physics instance without a browser (they ride in the scene extras as plain JSON, see arena.js).
import fs from 'node:fs';
import * as THREE from 'three';
import { Physics } from '../src/core/physics.js';

export function loadArenaPhysics() {
  const d = fs.readFileSync(new URL('../assets/arena/arena.glb', import.meta.url));
  const json = JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString('utf8'));
  const iw = json.scenes[json.scene || 0].extras.iw;
  const physics = new Physics();
  const p = new THREE.Vector3(), h = new THREE.Vector3(), q = new THREE.Quaternion();
  for (const c of iw.col) {
    p.set(c[0], c[1], c[2]); q.set(c[3], c[4], c[5], c[6]); h.set(Math.abs(c[7]), Math.abs(c[8]), Math.abs(c[9]));
    physics.addBox(p, h, q, 'arena', null);
  }
  const marks = {};
  for (const m of iw.mark) marks[m[0].replace(/^SPAWN_|^OBJ_/, '')] = { x: m[1], y: m[2], z: m[3] };
  return { physics, marks };
}
