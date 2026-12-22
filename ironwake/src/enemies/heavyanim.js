// src/enemies/heavyanim.js — body mechanics of the HV-9 "BULWARK" siege walker (owner: enemy AI
// designer). Purely visual except for footfalls (Heavy.onFootfall: dust, sound, camera shake).
//
// NODES (blender/enemies/build_heavy.py; models.js buildHeavy is the stand-in)
//   hull > body > { head > {eye, lamps}, mortar > tubes > muzzle_M0/1, gun_L/R > {spin_L/R, muzzle_GL/GR},
//     shield_L/R (yaw about the outer hinge), radiator > radcore, vents, beacon, muzzle_SL/SR,
//     leg_FL/FR/RL/RR (aimed at the ankle) > strut_* (slides down the leg axis) > foot_* (level) }
//   debris_0..5 (hidden armour shards)
//
// GAIT: feet are planted in WORLD space. A foot steps when its home spot has drifted too far; the
// two diagonal pairs alternate, so two feet always carry the hull. With `tracks` on (ram, skid)
// the claws come up and the feet roll along rigidly under the hull.
// POSE: Heavy writes targets into `this.p`; everything eases toward them.
import * as THREE from 'three';
import { Blinker, EyeCtl, ensureFx, cloneMaterial, isEmissive, shardMaterial, smooth01 } from './models.js';

export const HEAVY_RIG = {
  tubeElev: 56 * Math.PI / 180,      // authored elevation of the siege tubes (build_heavy.py TUBE_ELEV)
  legMin: 3.6, legMax: 7.4,          // telescoping leg (m, hip to ankle)
  stepAt: 1.5, stepYaw: 0.2,         // foot drift (m / rad) that triggers a step
  stepT: [0.62, 0.46], lift: 1.5,    // s per step (phase 1 / 2), foot lift (m)
  open: 1.16,                        // mantlet leaf angle when open (rad)
  shardGravity: 26,
};
const LEGS = [['FL', 0], ['FR', 1], ['RL', 1], ['RR', 0]];     // name, diagonal group

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _e = new THREE.Euler(), _up = new THREE.Vector3(0, 1, 0);
const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

/** Per-instance emissive level of every glowing mesh under a named node. */
class Glow {
  constructor(model, name) {
    this.mats = []; this.k = 1;
    const n = model.getObjectByName(name), cache = new Map();
    if (n) n.traverse((o) => {
      if (!o.isMesh || !isEmissive(o.material)) return;
      let m = cache.get(o.material);
      if (!m) { m = cloneMaterial(o.material); m.userData.base = m.emissiveIntensity; cache.set(o.material, m); this.mats.push(m); }
      o.material = m;
    });
  }
  set(k) { this.k = k; for (let i = 0; i < this.mats.length; i++) { const m = this.mats[i]; m.emissiveIntensity = m.userData.base * k; } }
  dispose() { for (const m of this.mats) m.dispose(); }
}

/** One free-flying piece of armour: world-space ballistics, a bounce, then it settles flat. */
class Shard {
  constructor(node) {
    this.node = node; this.on = false; this.rest = false; this.t = 0; this.smokeT = 0;
    this.vel = new THREE.Vector3(); this.axis = new THREE.Vector3(0, 1, 0); this.spin = 0;
    this.half = 0.2; this.flat = new THREE.Vector3(0, 1, 0); this.smoke = 2; this.hitN = 0;
  }
  step(dt, enemy) {
    if (!this.on || this.rest) return;
    const n = this.node, game = enemy.game;
    this.t += dt;
    this.vel.y -= HEAVY_RIG.shardGravity * dt;
    n.position.addScaledVector(this.vel, dt);
    n.quaternion.premultiply(_q.setFromAxisAngle(this.axis, this.spin * dt));
    // the plate's thickness axis in world space: how high its centre may lie above the ground
    _w.copy(this.flat).applyQuaternion(n.quaternion);
    const gy = game.physics.groundHeight(n.position.x, n.position.z);
    const lie = this.half + this.reach * Math.sqrt(Math.max(0, 1 - _w.y * _w.y));
    if (n.position.y < gy + lie) {
      if (this.vel.y < -6 && this.hitN < 4) { this.hitN++; enemy.onShardLand(n.position, this); }
      n.position.y += (gy + lie - n.position.y) * Math.min(1, dt * 24);
      if (this.vel.y < 0) this.vel.y *= -0.22;
      this.vel.x *= 0.72; this.vel.z *= 0.72; this.spin *= 0.55;
      // topple onto the nearer face
      if (_w.y < 0) _w.negate();
      _q2.setFromUnitVectors(_w, _up).multiply(n.quaternion);
      n.quaternion.slerp(_q2, Math.min(1, dt * (Math.abs(this.vel.y) < 2 ? 5 : 1.5)));
      if (this.t > 2 && _w.y > 0.9985 && this.vel.lengthSq() < 1.2) { this.rest = true; n.position.y = gy + this.half; n.quaternion.copy(_q2); }
    }
    if (this.t < this.smoke && !game.fx.freeze) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) { this.smokeT = 0.08; game.fx.spawn('iw_shard_smoke', n.position, null, 1.4 * (1 - this.t / this.smoke) + 0.5); }
    }
  }
}

export class HeavyAnimator {
  constructor(model, enemy) {
    this.enemy = enemy; this.model = model;
    ensureFx(enemy.game);
    const N = (n) => model.getObjectByName(n) || new THREE.Group();
    this.hull = N('hull'); this.body = N('body'); this.head = N('head'); this.mortar = N('mortar'); this.tubes = N('tubes');
    this.lamps = N('lamps');
    this.guns = [N('gun_L'), N('gun_R')]; this.spins = [N('spin_L'), N('spin_R')];
    this.shields = [N('shield_L'), N('shield_R')];
    this.bodyRest = this.body.position.clone();
    this.tubeRest = this.tubes.position.clone();
    this.legs = LEGS.map(([n, group]) => {
      const leg = N('leg_' + n), strut = N('strut_' + n), foot = N('foot_' + n);
      const d0 = new THREE.Vector3().copy(strut.position).add(foot.position), len0 = d0.length() || 1;
      const home = new THREE.Vector3().copy(this.bodyRest).add(leg.position).add(d0);
      return { name: n, group, leg, strut, foot, hip: leg.position.clone(), strutRest: strut.position.clone(), d0: d0.multiplyScalar(1 / len0), len0, home,
        ankle: home.y, x: 0, y: 0, z: 0, yaw: 0, fx: 0, fz: 0, fyaw: 0, tx: 0, tz: 0, tyaw: 0, t: -1, T: 0.5, front: n[0] === 'F', side: n[1] === 'L' ? 1 : -1, liftK: 0 };
    });
    // pose targets (Heavy writes) and eased values
    this.p = { crouch: 0, pitch: 0, roll: 0, open: 0, gunYaw: [0, 0], gunPitch: [0, 0], headYaw: 0, headPitch: 0, mortarYaw: 0, tube: 0, rear: 0, tracks: false, spin: 0, vents: 0.35, core: 0.6 };
    this.s = { crouch: 0, pitch: 0, roll: 0, open: 0, headYaw: 0, headPitch: 0, mortarYaw: 0, tube: 0, rear: 0, spin: 0, vents: 0.35, core: 0.6 };
    this.recoil = [0, 0]; this.gunKick = [0, 0]; this.jolt = [0, 0]; this.joltV = [0, 0];
    this.rock = { p: 0, r: 0, vp: 0, vr: 0, y: 0, vy: 0 };
    this.eye = new EyeCtl(model); this.beacon = new Blinker(model, 'beacon', 1.1, 0.2, 0);
    this.vents = new Glow(model, 'vents'); this.core = new Glow(model, 'radcore'); this.lampGlow = new Glow(model, 'lamps');
    this.lampK = 1;
    this.ownDebris = true;
    // world-space group for everything blown off the hull (scene child while the unit is spawned)
    this.loose = new THREE.Group(); this.loose.name = 'heavy_loose';
    this.shards = [];
    for (let i = 0; i < 6; i++) {
      const n = model.getObjectByName('debris_' + i);
      if (!n) continue;
      const s = new Shard(n); s.debris = true; s.speedK = (n.userData && n.userData.iw_debris_speed) || 1;
      s.half = (n.userData && n.userData.iw_half) || 0.12; s.reach = 0.9;
      this.shards.push(s);
    }
    this.leaves = this.shields.map((n) => { const s = new Shard(n); s.smoke = 3.2; return s; });
    this.dead = false; this.deadT = 0; this.stepSeq = 0;
  }

  /** Plant every foot under the hull (spawn / teleport). */
  plant() {
    const e = this.enemy, s = Math.sin(e.yaw), c = Math.cos(e.yaw);
    for (const L of this.legs) {
      L.x = e.pos.x + L.home.x * c + L.home.z * s; L.z = e.pos.z - L.home.x * s + L.home.z * c;
      L.y = e.game.physics.groundHeight(L.x, L.z); L.yaw = e.yaw; L.t = -1; L.liftK = 0;
    }
  }

  /** Impulse on the hull springs (local right / forward components of a hit, up = heave). */
  kick(right, fwd, heave = 0) { this.rock.vr -= right; this.rock.vp += fwd; this.rock.vy += heave; }
  /** A leaf of the mantlet flinches when it is struck. */
  joltShield(i, k) { this.joltV[i] += k; }
  fired() {}

  get moving() { for (const L of this.legs) if (L.t >= 0) return true; return false; }

  _gait(dt) {
    const e = this.enemy, R = HEAVY_RIG, s = Math.sin(e.yaw), c = Math.cos(e.yaw), ph = e.game.physics;
    if (this.p.tracks) {                       // crawling: feet ride with the hull
      const k = ease(dt, 0.12);
      for (const L of this.legs) {
        const hx = e.pos.x + L.home.x * c + L.home.z * s, hz = e.pos.z - L.home.x * s + L.home.z * c;
        // keep the residual offset, bleed it out
        L.x += e.stepX; L.z += e.stepZ;
        L.x += (hx - L.x) * k; L.z += (hz - L.z) * k; L.yaw = e.yaw; L.t = -1; L.liftK *= 1 - k;
        L.y = ph.groundHeight(L.x, L.z);
      }
      return;
    }
    let busy = -1, worst = -1, wErr = 1;
    const lead = R.stepT[e.phase] * 0.75;
    for (const L of this.legs) {
      const hx = e.pos.x + L.home.x * c + L.home.z * s, hz = e.pos.z - L.home.x * s + L.home.z * c;
      L.hx = hx; L.hz = hz;
      if (L.t >= 0) { busy = L.group; continue; }
      if (this.dead) continue;
      let dy = Math.abs(Math.atan2(Math.sin(e.yaw - L.yaw), Math.cos(e.yaw - L.yaw)));
      const err = Math.max(Math.hypot(hx + e.vel.x * 0.15 - L.x, hz + e.vel.z * 0.15 - L.z) / R.stepAt, dy / R.stepYaw);
      if (err > wErr) { wErr = err; worst = L.group; }
    }
    if (busy < 0 && worst >= 0 && this.p.rear < 0.05) {
      this.stepSeq++;
      for (const L of this.legs) if (L.group === worst) { L.t = 0; L.T = R.stepT[e.phase]; L.fx = L.x; L.fz = L.z; L.fyaw = L.yaw; }
    }
    for (const L of this.legs) {
      if (L.t < 0) continue;
      L.t += dt;
      const u = Math.min(1, L.t / L.T);
      // aim ahead of the hull so the hull rolls over the planted foot; retarget until late swing
      if (u < 0.7) {
        const a = e.yaw + (e.yawRate || 0) * lead * 0.6, sa = Math.sin(a), ca = Math.cos(a);
        L.tx = e.pos.x + L.home.x * ca + L.home.z * sa + e.vel.x * lead; L.tz = e.pos.z - L.home.x * sa + L.home.z * ca + e.vel.z * lead; L.tyaw = a;
      }
      const m = smooth01(u);
      L.x = L.fx + (L.tx - L.fx) * m; L.z = L.fz + (L.tz - L.fz) * m;
      L.yaw = L.fyaw + Math.atan2(Math.sin(L.tyaw - L.fyaw), Math.cos(L.tyaw - L.fyaw)) * m;
      // slow heave up, hard drop: the foot is thrown at the ground
      L.liftK = u < 0.6 ? smooth01(u / 0.6) : 1 - Math.pow((u - 0.6) / 0.4, 2.2);
      L.y = ph.groundHeight(L.x, L.z);
      if (u >= 1) {
        L.t = -1; L.liftK = 0;
        this.rock.vy -= 1.5; this.rock.vr += L.side * 0.05; this.rock.vp += L.front ? 0.03 : -0.03;
        e.onFootfall(L.x, L.y, L.z, L);
      }
    }
  }

  update(dt) {
    const e = this.enemy, p = this.p, s = this.s, K = this.rock;
    if (this.dead) this.deadT += dt;
    this._gait(dt);
    // ---- eased pose
    const k1 = ease(dt, 0.16), k2 = ease(dt, 0.09);
    s.crouch += (p.crouch - s.crouch) * ease(dt, this.dead ? 0.14 : 0.2);
    s.pitch += (p.pitch - s.pitch) * k1; s.roll += (p.roll - s.roll) * k1;
    s.open += (p.open - s.open) * ease(dt, p.open > s.open ? 0.13 : 0.18);
    s.rear += (p.rear - s.rear) * ease(dt, p.rear > s.rear ? 0.17 : 0.035);
    s.headYaw += (p.headYaw - s.headYaw) * k1; s.headPitch += (p.headPitch - s.headPitch) * k1;
    s.mortarYaw += (p.mortarYaw - s.mortarYaw) * ease(dt, 0.25); s.tube += (p.tube - s.tube) * ease(dt, 0.22);
    s.vents += (p.vents - s.vents) * k2; s.core += (p.core - s.core) * k1;
    s.spin += (p.spin - s.spin) * ease(dt, p.spin > s.spin ? 0.3 : 0.7);
    // hull springs: heave, pitch, roll
    K.vy += (-K.y * 90 - K.vy * 9) * dt; K.y += K.vy * dt;
    K.vp += (-K.p * 110 - K.vp * 9) * dt; K.p += K.vp * dt;
    K.vr += (-K.r * 110 - K.vr * 9) * dt; K.r += K.vr * dt;
    K.y = Math.max(-0.5, Math.min(0.5, K.y)); K.p = Math.max(-0.12, Math.min(0.12, K.p)); K.r = Math.max(-0.1, Math.min(0.1, K.r));
    // weight shift: the hull leans over the legs that carry it while a pair swings
    let sway = 0, dip = 0;
    for (const L of this.legs) if (L.t >= 0) { sway += L.side * (L.front ? 1 : -1) * L.liftK * 0.5; dip += L.liftK * 0.5; }
    const b = this.body, rear = s.rear;
    b.position.set(this.bodyRest.x - sway * 0.12, this.bodyRest.y - s.crouch + K.y + rear * 1.0 + dip * 0.12, this.bodyRest.z - rear * 0.7);
    b.rotation.set(s.pitch + K.p - rear * 0.2, 0, s.roll + K.r + sway * 0.012);
    _qi.copy(b.quaternion).invert();
    // ---- telescoping legs
    const sy = Math.sin(e.yaw), cy = Math.cos(e.yaw), R = HEAVY_RIG;
    for (const L of this.legs) {
      const dx = L.x - e.pos.x, dz = L.z - e.pos.z;
      const lift = L.liftK * R.lift + (L.front ? rear * 3.3 : 0);
      _v.set(dx * cy - dz * sy, L.y - e.pos.y + L.ankle + lift, dx * sy + dz * cy + (L.front ? rear * 0.8 : 0));
      _v.sub(b.position).applyQuaternion(_qi).sub(L.hip);
      let len = _v.length();
      _v.multiplyScalar(1 / Math.max(len, 1e-3));
      len = Math.max(R.legMin, Math.min(R.legMax, len));
      L.leg.quaternion.setFromUnitVectors(L.d0, _v);
      L.strut.position.copy(L.strutRest).addScaledVector(L.d0, len - L.len0);
      // the foot stays level and keeps its planted heading; claws tip up while crawling / lifted
      _q2.copy(b.quaternion).multiply(L.leg.quaternion).invert();
      _e.set((L.liftK * 0.16 + (L.front ? rear * 0.35 : 0)) * 1, L.yaw - e.yaw, 0, 'YXZ');
      L.foot.quaternion.copy(_q2).multiply(_q.setFromEuler(_e));
    }
    // ---- upper works
    this.head.rotation.set(s.headPitch, s.headYaw, 0, 'YXZ');
    this.mortar.rotation.y = s.mortarYaw;
    const rc = Math.max(this.recoil[0], this.recoil[1]);
    this.tubes.rotation.x = s.tube;
    _v.set(0, Math.sin(R.tubeElev - s.tube), Math.cos(R.tubeElev - s.tube)).multiplyScalar(-rc * 0.9);
    this.tubes.position.copy(this.tubeRest).add(_v);
    this.recoil[0] *= Math.exp(-dt / 0.16); this.recoil[1] *= Math.exp(-dt / 0.16);
    for (let i = 0; i < 2; i++) {
      const g = this.guns[i];
      g.rotation.set(p.gunPitch[i] - this.gunKick[i] * 0.02, p.gunYaw[i], 0, 'YXZ');
      this.gunKick[i] *= Math.exp(-dt / 0.05);
      this.spins[i].rotation.z += s.spin * 26 * dt * (i ? -1 : 1);
      if (!this.leaves[i].on) {
        this.joltV[i] += (-this.jolt[i] * 420 - this.joltV[i] * 26) * dt; this.jolt[i] += this.joltV[i] * dt;
        this.shields[i].rotation.y = (i ? -1 : 1) * (s.open * R.open + this.jolt[i]);
      }
    }
    // ---- lights
    if (this.dead) { this.eye.update(dt, e); for (const m of this.eye.mats) m.emissiveIntensity = 0; } else this.eye.update(dt, e);
    this.beacon.update(dt, e.alive);
    this.vents.set(this.dead ? 0.15 * Math.exp(-this.deadT * 0.3) : s.vents);
    this.core.set(this.dead ? 0.5 * Math.exp(-this.deadT * 0.35) : s.core * (0.92 + 0.08 * Math.sin(e.game.time * 7.3)));
    this.lampGlow.set(this.lampK);
    if (e.alive) { e.syncSim(); this.eye.sprite(e.game, e); this.beacon.sprite(e.game); }
    for (const S of this.leaves) S.step(dt, e);
    for (const S of this.shards) S.step(dt, e);
  }

  /** Tear a mantlet leaf off its hinge: it keeps its world pose and flies outward. */
  blowShield(i, out, up, rng) {
    const S = this.leaves[i], n = S.node, e = this.enemy;
    if (S.on) return;
    e.syncSim(); e.root.updateMatrixWorld(true);
    this.loose.attach(n);
    // pivot = the hinge; the slab's centre of mass is what flies: re-centre the node on it
    if (!S.centre) {
      const box = new THREE.Box3(), inv = new THREE.Matrix4(), m = new THREE.Matrix4(), one = new THREE.Box3();
      n.updateMatrixWorld(true); inv.copy(n.matrixWorld).invert();
      n.traverse((o) => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(one.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); } });
      S.centre = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
    }
    _v.copy(S.centre).applyQuaternion(n.quaternion);
    n.position.add(_v);
    for (const c of n.children) c.position.sub(S.centre);
    S.on = true; S.rest = false; S.t = 0; S.hitN = 0; S.smokeT = 0;
    S.half = 0.75; S.reach = 3.1;
    S.flat.set(i ? -0.2 : 0.2, 0.12, 0.97).normalize();      // the slab's own normal
    const a = e.yaw + (i ? -1 : 1) * 0.75;
    S.vel.set(Math.sin(a) * out, up, Math.cos(a) * out);
    S.axis.set(Math.cos(a), rng.sym(0.3), -Math.sin(a)).normalize(); S.spin = rng.range(1.4, 2.2);
  }

  /** Collapse: the authored shards leave the hull. */
  launchShards(rng) {
    const e = this.enemy;
    e.syncSim(); e.root.updateMatrixWorld(true);
    for (let i = 0; i < this.shards.length; i++) {
      const S = this.shards[i], a = (i / this.shards.length) * Math.PI * 2 + rng.sym(0.4), sp = rng.range(12, 24) * (0.6 + 0.4 * S.speedK);
      this.loose.attach(S.node);
      S.node.position.set(e.pos.x + Math.sin(a) * 3.4, e.pos.y + rng.range(6, 9), e.pos.z + Math.cos(a) * 3.4);
      S.node.quaternion.set(rng.sym(1), rng.sym(1), rng.sym(1), 1).normalize();
      S.vel.set(Math.sin(a) * sp, rng.range(12, 21), Math.cos(a) * sp);
      rng.onSphere(S.axis); S.spin = rng.range(3, 8); S.on = true; S.rest = false; S.t = 0; S.hitN = 3; S.node.visible = true;
      S.node.traverse((o) => { if (o.isMesh) o.material = shardMaterial(o.material, i % 3 !== 0); });
    }
  }

  dispose() { this.eye.dispose(); this.beacon.dispose(); this.vents.dispose(); this.core.dispose(); this.lampGlow.dispose(); }
}
