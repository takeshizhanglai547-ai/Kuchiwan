// Rapier 3D ラッパー。game.physics
import RAPIER from 'rapier';
import * as THREE from 'three';

// 衝突グループ（上位16bit=所属, 下位16bit=相手）
const B = { WORLD: 1, PLAYER: 2, NPC: 4, VEHICLE: 8, PROP: 16, RAGDOLL: 32, SENSOR: 64, PROJECTILE: 128, WALL_ONLY_PEOPLE: 256 };
const mk = (m, f) => ((m << 16) | f) >>> 0;
export const G = {
  BITS: B,
  WORLD: mk(B.WORLD, 0xffff),
  PLAYER: mk(B.PLAYER, B.WORLD | B.VEHICLE | B.PROP | B.WALL_ONLY_PEOPLE),
  NPC: mk(B.NPC, B.WORLD | B.VEHICLE | B.PROP | B.WALL_ONLY_PEOPLE),
  VEHICLE: mk(B.VEHICLE, B.WORLD | B.VEHICLE | B.PROP | B.PLAYER | B.NPC | B.RAGDOLL),
  PROP: mk(B.PROP, B.WORLD | B.VEHICLE | B.PROP | B.PLAYER | B.NPC | B.RAGDOLL),
  RAGDOLL: mk(B.RAGDOLL, B.WORLD | B.VEHICLE | B.PROP),
  PEOPLE_WALL: mk(B.WALL_ONLY_PEOPLE, B.PLAYER | B.NPC),
  RAY_ALL: mk(0xffff, B.WORLD | B.VEHICLE | B.PROP | B.PLAYER | B.NPC | B.RAGDOLL),
  RAY_WORLD: mk(0xffff, B.WORLD),
  RAY_SOLID: mk(0xffff, B.WORLD | B.VEHICLE | B.PROP),
};
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

export class Physics {
  constructor(game) { this.game = game; this.R = RAPIER; this.G = G; this.forceCbs = []; this.data = new Map(); this.hit = { dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), collider: null, tag: null, body: null, data: null }; }

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;
    this.queue = new RAPIER.EventQueue(true);
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  }

  /** collider に {tag, actor, ...} を結びつける。raycast と接触イベントで返る。 */
  setData(collider, data) { this.data.set(collider.handle, data); return collider; }
  userData(collider) { return collider ? this.data.get(collider.handle) || null : null; }
  removeCollider(c) { if (!c) return; this.data.delete(c.handle); this.world.removeCollider(c, true); }
  removeBody(b) { if (!b) return; for (let i = 0; i < b.numColliders(); i++) this.data.delete(b.collider(i).handle); this.world.removeRigidBody(b); }

  addStaticBox({ x, y, z, hx, hy, hz, ry = 0, groups = G.WORLD, friction = 0.8 }, tag = 'static') {
    _q.setFromEuler(_e.set(0, ry, 0));
    const c = this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(_q).setFriction(friction).setCollisionGroups(groups));
    return this.setData(c, typeof tag === 'string' ? { tag } : tag);
  }

  addStaticMesh(geometry, matrix = null, tag = 'static', groups = G.WORLD) {
    const p = geometry.attributes.position, v = new Float32Array(p.count * 3), t = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { t.fromBufferAttribute(p, i); if (matrix) t.applyMatrix4(matrix); v[i * 3] = t.x; v[i * 3 + 1] = t.y; v[i * 3 + 2] = t.z; }
    const idx = geometry.index ? new Uint32Array(geometry.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
    const c = this.world.createCollider(RAPIER.ColliderDesc.trimesh(v, idx).setCollisionGroups(groups));
    return this.setData(c, typeof tag === 'string' ? { tag } : tag);
  }

  /** origin/dir: {x,y,z}（dirは正規化）。戻り値は使い回しオブジェクト（保持しない）。 */
  raycast(o, d, maxDist, { groups = G.RAY_ALL, exclude = null, excludeBody = null, filter = null } = {}) {
    const r = this.ray; r.origin.x = o.x; r.origin.y = o.y; r.origin.z = o.z; r.dir.x = d.x; r.dir.y = d.y; r.dir.z = d.z;
    const h = this.world.castRayAndGetNormal(r, maxDist, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups, exclude || undefined, excludeBody || undefined, filter || undefined);
    if (!h) return null;
    const k = this.hit, t = h.timeOfImpact;
    k.dist = t; k.point.set(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); k.normal.set(h.normal.x, h.normal.y, h.normal.z);
    k.collider = h.collider; k.body = h.collider.parent(); k.data = this.userData(h.collider); k.tag = k.data?.tag || null;
    return k;
  }

  /** fn({a,b,force,colliderA,colliderB}) a/b=userData。ActiveEvents.CONTACT_FORCE_EVENTS を付けたcolliderで発火。 */
  onContactForce(fn) { this.forceCbs.push(fn); }

  step(dt) {
    if (dt <= 0) return;
    this.world.timestep = dt; this.world.step(this.queue);
    this.queue.drainContactForceEvents((ev) => {
      const ca = this.world.getCollider(ev.collider1()), cb = this.world.getCollider(ev.collider2());
      const p = { a: this.userData(ca), b: this.userData(cb), force: ev.totalForceMagnitude(), colliderA: ca, colliderB: cb };
      for (const f of this.forceCbs) f(p);
    });
    this.queue.drainCollisionEvents(() => {});
  }
}
