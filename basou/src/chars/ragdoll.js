// Rapier の関節人形。骨の初期回転はすべて単位なので「剛体の回転 = 骨の世界回転」として扱える。
import * as THREE from 'three';
const V = THREE.Vector3, Q = THREE.Quaternion, _a = new V(), _b = new V(), _c = new V(), _q = new Q(), _p = new Q(), _Y = new V(0, 1, 0);
// [名前, 始点の骨, 終点の骨(or 上向き長さ), 親, 半径, 質量, 振れ角の上限(rad)]
const DEF = [['pelvis', 'pelvis', 'spine_02', null, 0.115, 11, 0], ['chest', 'spine_02', 'neck_01', 'pelvis', 0.125, 14, 0.7], ['head', 'head', 0.13, 'chest', 0.085, 4.5, 0.75]];
for (const s of ['l', 'r']) DEF.push(['ua_' + s, 'upperarm_' + s, 'lowerarm_' + s, 'chest', 0.042, 1.8, 1.5], ['la_' + s, 'lowerarm_' + s, 'hand_' + s, 'ua_' + s, 0.036, 1.5, 0], ['th_' + s, 'thigh_' + s, 'calf_' + s, 'pelvis', 0.066, 5, 1.05], ['ca_' + s, 'calf_' + s, 'foot_' + s, 'th_' + s, 0.05, 3.2, 0]);

export class Ragdoll {
  /** ch: Character（rest: 骨名→初期世界位置, world(b,pos,quat): 骨の現在の世界姿勢） */
  constructor(game, ch, { velocity = null, impulse = null, point = null, spin = 0 } = {}) {
    const P = this.P = game.physics, R = P.R, W = P.world, rest = ch.rest; this.parts = []; this.by = {}; this.joints = [];
    const vel = velocity ? _c.set(velocity.x, velocity.y, velocity.z) : impulse ? _c.set(impulse.x, impulse.y, impulse.z).multiplyScalar(1 / 52) : _c.set(0, 0, 0), v = vel.clone().clampLength(0, 26);
    for (const [name, a, b, par, r, m, lim] of DEF) {
      const p = new V(), q = new Q(); ch.world(a, p, q); const d = typeof b === 'number' ? new V(0, b, 0.015) : rest[b].clone().sub(rest[a]), L = d.length(), bone = ch.index[a];
      const body = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinearDamping(0.12).setAngularDamping(1.6).setCcdEnabled(true).setAdditionalSolverIterations(4));
      const mid = d.clone().multiplyScalar(0.5), h = Math.max(0.01, L / 2 - r * 0.72); _q.setFromUnitVectors(_Y, d.clone().normalize());
      const c = W.createCollider(R.ColliderDesc.capsule(h, r).setTranslation(mid.x, mid.y, mid.z).setRotation(_q).setMass(m).setFriction(0.95).setRestitution(0.08).setCollisionGroups(P.G.RAGDOLL), body); P.setData(c, { tag: 'ragdoll', character: ch });
      const k = name === 'chest' || name === 'head' ? 1.22 : name.startsWith('ca') ? 0.62 : 1; body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true); body.setAngvel({ x: v.z * 0.35 + spin, y: spin * 0.8, z: -v.x * 0.35 }, true);
      const o = { name, bone, body, a, lim, m }; this.parts.push(o); this.by[name] = o;
      if (par) {
        const pp = this.by[par], a1 = rest[a].clone().sub(rest[pp.a]); let J; const elbow = name.startsWith('la'), knee = name.startsWith('ca'); o.par = pp;
        if (elbow || knee) { const ax = ch.hinge[name]; J = R.JointData.revolute(a1, { x: 0, y: 0, z: 0 }, ax); const j = W.createImpulseJoint(J, pp.body, body, true); j.setLimits(0, 2.45); this.joints.push(j); } else { J = R.JointData.spherical(a1, { x: 0, y: 0, z: 0 }); this.joints.push(W.createImpulseJoint(J, pp.body, body, true)); }
      }
    }
    if (impulse && point) { let best = this.by.chest, bd = 1e9; for (const o of this.parts) { const t = o.body.translation(), d = (t.x - point.x) ** 2 + (t.y - point.y) ** 2 + (t.z - point.z) ** 2; if (d < bd) { bd = d; best = o; } } _a.set(impulse.x, impulse.y, impulse.z).clampLength(0, 60).multiplyScalar(0.25); best.body.applyImpulse(_a, true); }
  }
  /** 振れすぎた関節を戻す（球関節に角度制限が無いため） */
  limit(dt) {
    for (const o of this.parts) {
      if (!o.lim) continue; const a = o.par.body.rotation(), b = o.body.rotation(); _p.set(a.x, a.y, a.z, a.w); _q.copy(_p).invert().multiply(_a4.set(b.x, b.y, b.z, b.w)); if (_q.w < 0) { _q.x *= -1; _q.y *= -1; _q.z *= -1; _q.w *= -1; }
      const s = Math.hypot(_q.x, _q.y, _q.z), ang = 2 * Math.atan2(s, _q.w), ex = ang - o.lim; if (ex <= 0 || s < 1e-5) continue;
      const w = o.body.angvel(), wp = o.par.body.angvel(), k = Math.min(1, dt * 60) * Math.min(6, ex * 14); _b.set(_q.x, _q.y, _q.z).multiplyScalar(-k / s).applyQuaternion(_p); const rel = (w.x - wp.x) * _b.x + (w.y - wp.y) * _b.y + (w.z - wp.z) * _b.z; if (rel > k * k) continue;
      o.body.setAngvel({ x: w.x + _b.x * 0.35, y: w.y + _b.y * 0.35, z: w.z + _b.z * 0.35 }, true);
    }
  }
  read(name, pos, quat) { const b = this.by[name].body, t = b.translation(), r = b.rotation(); pos?.set(t.x, t.y, t.z); quat?.set(r.x, r.y, r.z, r.w); }
  dispose() { for (const o of this.parts) this.P.removeBody(o.body); this.parts.length = 0; this.by = {}; }
}
const _a4 = new Q();
