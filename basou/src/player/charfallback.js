// 人物担当のモデルが無い時の代用品。API は chars/character.js と同じ。
import * as THREE from 'three';
export class FallbackCharacter {
  constructor(game, arch, o = {}) {
    this.game = game; this.arch = arch; this.height = arch === 'ume' || arch === 'kiyo' ? 1.48 : 1.68; this.root = new THREE.Group(); this.ready = Promise.resolve(this); this.t = 0; this.clip = 'idle'; this.loco = { speed: 0 }; this.fallback = true; this.ragdollPos = new THREE.Vector3(); void o;
    const k = this.height / 1.6, sk = new THREE.MeshStandardMaterial({ color: '#d9a983', roughness: 0.7 }), cl = new THREE.MeshStandardMaterial({ color: arch === 'ume' ? '#7a5a75' : '#46617d', roughness: 0.9 }), pt = new THREE.MeshStandardMaterial({ color: '#33343c', roughness: 0.9 }), hr = new THREE.MeshStandardMaterial({ color: '#cfd0d2', roughness: 0.8 });
    const J = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }, M = (p, r, l, m, y) => { const e = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m); e.position.y = y; e.castShadow = true; p.add(e); return e; };
    const b = this.b = {}; this.body = J(this.root, 0, 0, 0); b.hips = J(this.body, 0, 0.86 * k, 0); b.chest = J(b.hips, 0, 0.3 * k, 0); M(b.chest, 0.15, 0.3 * k, cl, 0); b.head = J(b.chest, 0, 0.38 * k, 0); const hd = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), sk); hd.castShadow = true; b.head.add(hd); const hh = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 12), hr); hh.position.set(0, 0.025, -0.022); b.head.add(hh);
    for (const [s, x] of [['L', 1], ['R', -1]]) { const a = b['arm' + s] = J(b.chest, x * 0.19, 0.2 * k, 0); M(a, 0.045, 0.24 * k, cl, -0.14 * k); const f = b['fore' + s] = J(a, 0, -0.3 * k, 0); M(f, 0.036, 0.2 * k, sk, -0.12 * k); b['hand' + s] = J(f, 0, -0.27 * k, 0); const l = b['leg' + s] = J(b.hips, x * 0.09, 0, 0); M(l, 0.065, 0.3 * k, pt, -0.2 * k); const c = b['calf' + s] = J(l, 0, -0.42 * k, 0); M(c, 0.05, 0.3 * k, pt, -0.2 * k); b['foot' + s] = J(c, 0, -0.42 * k, 0); }
  }
  play(c) { this.clip = c; } setLocomotion(o) { this.loco = o; this.clip = 'loco'; }
  oneShot(c, { onEnd } = {}) { const d = { punch1: 0.36, punch2: 0.36, kick: 0.55, swing: 0.42, swing2h: 0.7, roll: 0.7, getup: 1.1, throw: 0.5, fire: 0.3, enter_car: 0.9, exit_car: 0.8, land: 0.25 }[c] || 0.5; this.shot = { c, t: 0, d, onEnd }; return d; }
  lookAt() {} setExpression() {} setTalking() {} setLOD() {}
  bone(a) { return this.b[{ handR: 'handR', handL: 'handL', head: 'head', hips: 'hips', chest: 'chest', footL: 'footL', footR: 'footR' }[a]] || this.root; }
  attach(a, o) { this.bone(a).add(o); } detach(o) { o.removeFromParent(); }
  setRagdoll(on, { impulse } = {}) {
    const P = this.game.physics; if (on && !this.rb && P?.world) { const p = this.root.getWorldPosition(new THREE.Vector3()); this.rb = P.world.createRigidBody(P.R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + 0.8, p.z).setLinearDamping(0.3).setAngularDamping(1.5).setCcdEnabled(true)); const c = P.world.createCollider(P.R.ColliderDesc.capsule(0.45, 0.18).setMass(48).setFriction(0.9).setCollisionGroups(P.G.RAGDOLL), this.rb); P.setData(c, { tag: 'ragdoll' }); if (impulse) this.rb.setLinvel({ x: impulse.x / 48, y: impulse.y / 48, z: impulse.z / 48 }, true); this.rb.setAngvel({ x: 4, y: 1, z: 2 }, true); this.ragdollPos.copy(p); } else if (!on && this.rb) { P.removeBody(this.rb); this.rb = null; this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0); }
  }
  update(dt) {
    this.t += dt; const b = this.b, sp = this.clip === 'loco' ? this.loco.speed || 0 : 0; let w = sp > 0.1 ? Math.min(1, 0.35 + sp / 9) : 0; this.ph = (this.ph || 0) + dt * (4 + sp * 1.7); const s = Math.sin(this.ph) * w;
    const sit = ['sit', 'drive', 'ride_bike', 'ride_scooter'].includes(this.clip);
    b.legL.rotation.x = sit ? -1.4 : s; b.legR.rotation.x = sit ? -1.4 : -s; b.calfL.rotation.x = sit ? 1.4 : Math.max(0, -s) * 1.3; b.calfR.rotation.x = sit ? 1.4 : Math.max(0, s) * 1.3; b.armL.rotation.x = sit ? -1.0 : -s * 1.1; b.armR.rotation.x = sit ? -1.0 : s * 1.1; b.foreL.rotation.x = b.foreR.rotation.x = sit ? -0.5 : -0.35 - w * 0.9; b.chest.rotation.x = 0.12 + w * 0.3; b.hips.position.y = 0.86 * this.height / 1.6 - (this.loco.crouch ? 0.3 : 0);
    const h = this.shot; if (h) { h.t += dt; const k = Math.sin(Math.min(1, h.t / h.d) * Math.PI); if (/punch|swing|throw|fire/.test(h.c)) { b.armR.rotation.x = -1.6 * k - 0.2; b.foreR.rotation.x = -0.4; } else if (h.c === 'kick') b.legR.rotation.x = -1.5 * k; else if (h.c === 'roll') this.body.rotation.x = h.t / h.d * 6.28; if (h.t >= h.d) { this.shot = null; if (!this.rb) this.body.rotation.x = 0; h.onEnd?.(); } }
    if (this.rb) { const p = this.rb.translation(), q = this.rb.rotation(); this.ragdollPos.set(p.x, p.y - 0.2, p.z); this.body.position.set(0, 0, 0); this.root.position.set(p.x, p.y, p.z); this.root.quaternion.set(q.x, q.y, q.z, q.w); this.body.position.y = -0.8; }
  }
  dispose() { this.setRagdoll(false); this.root.removeFromParent(); }
}
/** 本物があれば本物、無ければ代用 */
export async function loadCharacterClass(game) {
  try { const m = await import('../chars/character.js'); if (m.preloadCharacters) await m.preloadCharacters(game); if (m.Character) return m.Character; } catch (e) { console.warn('[player] character fallback:', e?.message); }
  return FallbackCharacter;
}
