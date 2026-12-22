import R from '@dimforge/rapier3d-compat'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, n) { return n(s === 'rapier' ? '@dimforge/rapier3d-compat' : s, c); } });
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const J = (n) => JSON.parse(fs.readFileSync(`${ROOT}/data/${n}.json`, 'utf8'));
export const DEFS = J('vehicles'), WEAPONS = J('weapons');
const { Rig } = await import('../src/player/rig.js'); await R.init();
export function makeRig(def, { slope = 0, surface = 'asphalt', vy = 0 } = {}) {
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60; const a = -slope * Math.PI / 180, q = { x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) };
  const g = w.createCollider(R.ColliderDesc.cuboid(3000, 1, 3000).setTranslation(0, -Math.cos(a), -Math.sin(a)).setRotation(q)); void g;
  const body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 0.1, 0).setRotation(q).setLinvel(0, vy, 0).setCcdEnabled(true));
  const [bw, bh, bl] = def.dims, cl = def.clearance; w.createCollider(R.ColliderDesc.cuboid(bw / 2, (bh - cl) / 2, bl / 2).setTranslation(0, cl + (bh - cl) / 2, 0).setDensity(0), body);
  const ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }), hit = {};
  const rig = new Rig(body, def, { raycast(o, d, m) { ray.origin = o; ray.dir = d; const h = w.castRayAndGetNormal(ray, m, true, undefined, undefined, undefined, body); if (!h) return null; hit.dist = h.timeOfImpact; hit.normal = h.normal; hit.point = { x: o.x + d.x * hit.dist, y: o.y + d.y * hit.dist, z: o.z + d.z * hit.dist }; hit.body = h.collider.parent(); return hit; }, surfaceAt: () => surface });
  rig.applyMass(); w.step(); return { w, body, rig };
}
export const stepRig = (s, c, n = 1) => { for (let i = 0; i < n; i++) { s.rig.step(1 / 60, c); s.w.step(); } };
