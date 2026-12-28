// 乗り物システム。game.vehicles
// 操縦側への約束: v.setControls({throttle:-1..1, brake:0..1, steer:-1..1(正=右), handbrake, boost, hold}) を毎ステップ呼ぶ。
//   0.5秒呼ばれなければ自動で駐車ブレーキ。throttle<0 は「制動→後退」。brake は停止後に後退へ移る(hold:true なら止まったまま)。
//   v.driver / v.passengers は actor。乗員の character.root は乗車中 v.object の子になる（呼び出し側は root を動かさない）。
//   actor.inVehicle に乗っている車。owner.onEnterVehicle?(v,seat) / owner.onExitVehicle?(v,{force}) を呼ぶ。
//   setRail({speed, path:[{x,z}]?, loop?}) は物理なしの遠距離走行。path が無ければ steer で曲がる。takeHit/衝突で自動解除。
import * as THREE from 'three';
import { Rig } from './rig.js';
import { loadGroup, findModel, cloneModel, placeholderVehicle } from './models.js';
import { streamStatics } from './statics.js';
import { createCarBatches } from './carbatch.js';
import { clamp, damp, heightAt, roadLift, surfaceAt, waterAt, headingOf, turnToward, wrap, fwdOf, approach } from './util.js';
const V = THREE.Vector3, Q = THREE.Quaternion; const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _q = new Q(), _q2 = new Q(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _n = new V(), _out = [];
const NEUTRAL = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false, hold: false };
const HARD = new Set(['asphalt', 'floor', 'rock', 'concrete']); let PH = null;   // physics

export const occupant = (x) => { if (!x) return null; const o = x.actor ? x : (x.owner && x.owner.actor ? x.owner : null); const actor = x.actor || x; return { obj: o || x, actor, character: o?.character || x.character || null }; };

class Vehicle {
  constructor(sys, type, o) {
    const game = this.game = sys.game, d = this.def = sys.defs[type]; this.sys = sys; this.type = type; this.id = `v${++sys.seq}`;
    this.controls = { ...NEUTRAL }; this.ctlT = 9; this.seats = d.seats.map(() => null); this.seatPos = d.seats.map((s) => new V(...s)); this.persistent = !!o.persistent; this.locked = !!o.locked; this.free = o.free ?? (!!o.persistent && !o.locked);
    this.speed = 0; this.burning = false; this.burnT = 0; this.wreck = false; this.flooded = false; this.fallen = false; this.boost = 1; this.rail = null; this.t = 0; this.upT = 0; this.stuckT = 0; this.sirenOn = false; this.hornOn = false; this.lights = false; this.lean = 0; this.gait = 0; this.dents = 0; this.airZ = new V(); this.wasAir = 0; this.jumpCd = 0; this.lastHitter = null; this.smokeT = 0;
    const x = o.x || 0, z = o.z || 0, h = o.heading || 0, y = (o.y ?? heightAt(game, x, z)) + 0.04;
    this.heading = h; this.cur = { p: new V(x, y, z), q: new Q().setFromEuler(new THREE.Euler(0, h, 0)) }; this.prev = { p: this.cur.p.clone(), q: this.cur.q.clone() }; this.v1 = new V();
    this.actor = { kind: 'vehicle', pos: new V(x, y, z), vel: new V(), heading: h, radius: Math.hypot(d.dims[0], d.dims[2]) * 0.42, height: d.dims[1], hp: d.hp, maxHp: d.hp, alive: true, down: false, faction: 'vehicle', name: d.name, owner: this, takeHit: (hit) => this.takeHit(hit) };
    // --- 見た目
    this.object = new THREE.Group(); this.object.name = 'veh_' + type; this.tilt = new THREE.Group(); this.object.add(this.tilt);
    const src = findModel('vehicles', d.model) || findModel('vehicles', type); this.model = src ? cloneModel(src, true) : placeholderVehicle(type, d); this.lodN = null; this.fullN = []; if (src) { for (const c of this.model.children) if (/^LOD1/.test(c.name)) { this.lodN = c; c.visible = false; } else this.fullN.push(c); if (this.lodN) this.model.traverse((n) => { if (n.isMesh && /detail|lamp|glass/i.test(n.material?.name || '')) n.castShadow = false; }); } this.tilt.add(this.model); this._scan(o.color || sys.rng.pick(d.colors || ['#ffffff']), !!src); this.parts = this.lodN && sys.batch ? sys.batch.add(this.model) : [];
    this.object.position.copy(this.cur.p); this.object.quaternion.copy(this.cur.q); game.scene.add(this.object);
    this._body(y); game.actors?.add(this.actor);
  }
  get hp() { return this.actor.hp; } set hp(v) { this.actor.hp = v; }
  get driver() { return this.seats[0]?.actor || null; }
  get passengers() { const o = []; for (let i = 1; i < this.seats.length; i++) if (this.seats[i]) o.push(this.seats[i].actor); return o; }
  get destroyed() { return this.wreck; }
  get pos() { return this.actor.pos; }
  get rpm() { return clamp(Math.abs(this.speed) / (this.def.topSpeed / 3.6) * 0.8 + Math.abs(this.rig.engine) * 0.2, 0, 1.3); }

  _scan(color, real) {
    this.wheelN = []; this.legN = []; this.lampN = []; const seen = new Map(); this.color = color;
    this.model.traverse((n) => {
      const m = /^(WHEEL|LEG)_(FL|FR|RL|RR|F|R)$/.exec(n.name); if (m) { (m[1] === 'WHEEL' ? this.wheelN : this.legN).push({ n, k: m[2], y: n.position.y, q: n.quaternion.clone() }); n.rotation.order = 'YXZ'; }
      const s = /^SEAT_(\d)$/.exec(n.name); if (s) { const i = +s[1]; if (i < this.seatPos.length) { n.updateWorldMatrix(true, false); this.model.updateWorldMatrix(true, false); this.seatPos[i].setFromMatrixPosition(n.matrixWorld).applyMatrix4(_m.copy(this.model.matrixWorld).invert()); } }
      if (n.name === 'PEDAL') this.pedalN = n; if (n.name === 'STEER') { this.steerN = n; const t = n.userData?.tilt; this.steerAx = t != null ? new V(0, Math.cos(t), Math.sin(t)) : null; this.steerQ = n.quaternion.clone(); } if (n.name === 'SIREN') this.sirenN = n; if (/^(NECK|HEAD|TAIL)/.test(n.name)) (this.horseN ||= {})[n.name] = { n, q: n.quaternion.clone() };
      if (/^LIGHT_(HEAD|TAIL)/.test(n.name)) this.lampN.push({ n, head: /HEAD/.test(n.name), p: null });
      if (n.isMesh) { const ms = Array.isArray(n.material) ? n.material : [n.material]; const r = ms.map((mm) => { if (!/paint|coat|tint/i.test(mm.name || '')) return mm; if (!seen.has(mm)) { const c = mm.clone(); c.color.set(color); c.userData = {}; seen.set(mm, c); } return seen.get(mm); }); n.material = Array.isArray(n.material) ? r : r[0]; }
    });
    this.paints = [...seen.values()]; void real;
    this.model.updateWorldMatrix(true, true); const inv = _m.copy(this.model.matrixWorld).invert().clone();
    for (const l of this.lampN) { l.p = new V().setFromMatrixPosition(l.n.matrixWorld).applyMatrix4(inv); if (l.n.isMesh && l.p.lengthSq() < 0.01) { l.n.geometry.computeBoundingBox(); l.n.geometry.boundingBox.getCenter(l.p).applyMatrix4(l.n.matrixWorld).applyMatrix4(inv); } }
    if (!this.lampN.length && this.def.light) { const w = this.def.dims[0] * 0.36, L = this.def.light, two = this.def.style === 'car' && !/senior/.test(this.type) ? [w, -w] : [0]; for (const x of two) { this.lampN.push({ head: true, p: new V(x, L.y, L.z) }, { head: false, p: new V(x, L.y, -this.def.dims[2] / 2) }); } }
  }
  _body(y) {
    const { R, world, G } = PH, d = this.def, [w, h, l] = d.dims, c = d.clearance, B = G.BITS, p = this.cur.p, q = this.cur.q;
    this.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, y, p.z).setRotation(q).setCcdEnabled(d.topSpeed > 40).setAngularDamping(0.15));
    // 人との接触は自前判定（運動学ボディに当たって急停止しないように人のビットを外す）
    const grp = ((B.VEHICLE << 16) | (B.WORLD | B.VEHICLE | B.PROP | B.RAGDOLL)) >>> 0; this.colliders = [];
    const add = (hx, hy, hz, x, yy, z, r = 0.05) => { r = Math.min(r, hx * 0.5, hy * 0.5, hz * 0.5); const cd = R.ColliderDesc.roundCuboid(hx - r, hy - r, hz - r, r).setTranslation(x, yy, z).setDensity(0).setFriction(0.32).setRestitution(0.12).setCollisionGroups(grp).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(d.mass * 28); const k = world.createCollider(cd, this.body); PH.setData(k, { tag: 'vehicle', vehicle: this, actor: this.actor }); this.colliders.push(k); };
    if (d.style === 'horse') { add(0.27, 0.42, 1.0, 0, 1.18, 0.05, 0.2); }
    else if (d.style === 'bike') { add(0.17, (h - c) / 2, l / 2 - 0.1, 0, c + (h - c) / 2, 0, 0.1); }
    else if (d.bed) { const b = d.bed, my = c + (b.y - c) / 2; add(w / 2, (b.y - c) / 2, l / 2, 0, my, 0); add(w / 2 - 0.03, (h - b.y) / 2, (d.cab.z1 - d.cab.z0) / 2, 0, b.y + (h - b.y) / 2, (d.cab.z1 + d.cab.z0) / 2); const bz = (b.z0 + b.z1) / 2, bl = (b.z1 - b.z0) / 2; for (const s of [-1, 1]) add(0.03, b.wall / 2, bl, s * (w / 2 - 0.03), b.y + b.wall / 2, bz, 0.02); add(w / 2, b.wall / 2, 0.03, 0, b.y + b.wall / 2, b.z0, 0.02); }
    else { const low = h < 1.7; add(w / 2, (h - c) * 0.3, l / 2, 0, c + (h - c) * 0.3, 0, 0.08); add(w / 2 * 0.9, (h - c) * 0.22, low ? l * 0.27 : l * 0.46, 0, c + (h - c) * 0.77, low ? -l * 0.06 : 0); }
    const game = this.game, hit = { groups: G.RAY_SOLID, excludeBody: this.body };
    this.rig = new Rig(this.body, d, { raycast: (o, dir, m) => PH.raycast(o, dir, m, hit), surfaceAt: (x, z) => this.onDeck ? 'floor' : surfaceAt(game, x, z), wet: () => (game.sky?.weather === 'rain' ? 1 : 0) }); this.rig.applyMass();
  }
  setControls(c) { if (this.dead) return; const k = this.controls; k.throttle = clamp(c.throttle || 0, -1, 1); k.brake = clamp(c.brake || 0, 0, 1); k.steer = clamp(c.steer || 0, -1, 1); k.handbrake = !!c.handbrake; k.boost = !!c.boost; k.hold = !!c.hold; this.ctlT = 0; if (k.throttle || k.brake || k.steer) { if (this.body.isSleeping()) this.body.wakeUp(); } }

  // ---- 乗り降り
  freeSeat(from = 0) { for (let i = from; i < this.seats.length; i++) if (!this.seats[i]) return i; return -1; }
  /** 乗り込み口（地面の点）。side 指定が無ければ from に近い側 */
  doorPos(seat, out, from = null) {
    const s = this.seatPos[seat] || this.seatPos[0], w = this.def.dims[0] / 2 + 0.42; let side = Math.abs(s.x) > 0.12 ? Math.sign(s.x) : 1;
    if (Math.abs(s.x) <= 0.12 && from) { _a.copy(from).sub(this.cur.p).applyQuaternion(_q.copy(this.cur.q).invert()); side = _a.x >= 0 ? 1 : -1; }
    out.set(side * w, 0, this.def.style === 'car' ? clamp(s.z + 0.05, -this.def.dims[2] / 2, this.def.dims[2] / 2) : s.z).applyQuaternion(this.cur.q).add(this.cur.p); const g = heightAt(this.game, out.x, out.z); if (Math.abs(out.y - g) < 1.5) out.y = g; return out;
  }
  enter(x, seat = 0) {
    const r = occupant(x); if (!r || this.wreck || this.dead) return false; if (seat == null || seat < 0 || (this.seats[seat] && this.seats[seat].actor !== r.actor)) seat = this.freeSeat(seat > 0 ? 1 : 0); if (seat < 0) return false;
    if (r.actor.inVehicle) r.actor.inVehicle.exit(r.actor, { silent: true });
    this.seats[seat] = r; r.seat = seat; r.actor.inVehicle = this; if (r.obj !== r.actor) r.obj.vehicle = this; r.y = 0; r.fresh = 0;
    const ch = r.character; if (ch?.root) { this.tilt.add(ch.root); ch.root.position.copy(this.seatPos[seat]).y -= 0.45; ch.root.rotation.set(0, 0, 0); ch.play?.(seat === 0 ? this.def.anim : this.def.style === 'car' ? 'sit' : 'sit', { fade: 0.2 }); }
    if (seat === 0) { this.fallen = false; if (this.body.isSleeping()) this.body.wakeUp(); this.setRail(this.rail && r.actor.kind !== 'player' ? this.rail : null); this.controls = { ...NEUTRAL }; }
    r.obj.onEnterVehicle?.(this, seat); if (r.actor.kind === 'player') this.game.events.emit('player:enterVehicle', { v: this, seat }); return true;
  }
  /** force: true | Vector3(速度) で投げ出し。戻り値 降車位置 */
  exit(x, { force = null, silent = false, pos = null } = {}) {
    const r0 = occupant(x), i = this.seats.findIndex((s) => s && (s.actor === r0?.actor)); if (i < 0) return null; const r = this.seats[i]; this.seats[i] = null; r.actor.inVehicle = null; if (r.obj !== r.actor && r.obj.vehicle === this) r.obj.vehicle = null;
    const p = r.exitPos || (r.exitPos = new V()); if (pos) p.copy(pos); else if (force) { p.copy(this.seatPos[i]).applyQuaternion(this.cur.q).add(this.cur.p); p.y += force === true ? 0.1 : 0.5; } else this._exitSpot(i, p);
    r.actor.pos.copy(p); r.actor.vel?.copy(this.actor.vel); const ch = r.character; if (ch?.root) { this.game.scene.add(ch.root); ch.root.position.copy(p); ch.root.rotation.set(0, this.heading, 0); }
    if (i === 0) { this.controls = { ...NEUTRAL }; this.ctlT = 9; this.horn(false); } r.actor.heading = this.heading;
    r.obj.onExitVehicle?.(this, { force, silent, pos: p }); if (r.actor.kind === 'player' && !silent) this.game.events.emit('player:exitVehicle', { v: this });
    if (force) { const v = force === true ? _d.set(this.rig.left.x * Math.sign(this.seatPos[i].x || 1) * 3.2, 2.2, this.rig.left.z * Math.sign(this.seatPos[i].x || 1) * 3.2).add(this.actor.vel) : _d.copy(force); const s = v.length(); r.actor.takeHit?.({ dmg: silent ? 0 : clamp((s - 5) * 1.4, 2, 30), dir: v.clone().multiplyScalar(1 / Math.max(s, 1e-3)), force: s, from: this.lastHitter, weapon: 'eject', type: 'fall', ragdoll: true }); }
    return p;
  }
  _exitSpot(i, out) {
    const G = PH.G, sx = this.seatPos[i].x, w = this.def.dims[0] / 2 + 0.5, L = this.def.dims[2] / 2; const s0 = Math.abs(sx) > 0.12 ? Math.sign(sx) : 1, z = this.seatPos[i].z;
    const c = [[s0 * w, z], [-s0 * w, z], [s0 * w, z - 1], [0, -L - 0.6], [0, L + 0.6]];
    for (const [cx, cz] of c) { out.set(cx, 0.9, cz).applyQuaternion(this.cur.q).add(this.cur.p); _a.copy(this.cur.p); _a.y += Math.max(0.9, this.seatPos[i].y); _b.copy(out).sub(_a); const D = _b.length(); _b.multiplyScalar(1 / D); const h = PH.raycast(_a, _b, D + 0.3, { groups: G.RAY_SOLID, excludeBody: this.body }); if (h) continue; _b.set(0, -1, 0); out.y += 0.4; const g = PH.raycast(out, _b, 4, { groups: G.RAY_SOLID, excludeBody: this.body }); out.y = g ? g.point.y : heightAt(this.game, out.x, out.z); return out; }
    out.copy(this.cur.p); out.y += this.def.dims[1] + 0.1; return out;
  }
  ejectAll(vel) { for (const s of this.seats) if (s) this.exit(s.actor, { force: vel ? _c.copy(vel).clone() : true }); }

  // ---- 状態
  horn(on) { if (on === this.hornOn) return; this.hornOn = on; if (on) { this.hornH?.stop?.(); this.hornH = this.game.audio?.play?.(this.def.style === 'horse' ? 'neigh' : this.type === 'bicycle' ? 'bell' : this.def.mass > 3000 ? 'horn_big' : 'horn', { pos: this.actor.pos, vol: 0.8, loop: this.def.style === 'car' }); this.game.events.emit('horn', { v: this, pos: this.actor.pos }); } else { this.hornH?.stop?.(); this.hornH = null; } }
  siren(on) { on = !!on && !!this.def.siren; if (on === this.sirenOn) return; this.sirenOn = on; if (on) this.sirenH = this.game.audio?.play?.('siren', { pos: this.actor.pos, vol: 0.6, loop: true }); else { this.sirenH?.stop?.(); this.sirenH = null; } }
  setRail(r) {
    if (this.dead) return;
    if (!r === !this.rail && (!r || r === this.rail)) { this.rail = r; return; } const R = PH.R; const was = this.rail; this.rail = r;
    if (r && !was) { this.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true); r.i ??= 0; }
    else if (!r && was) { this.body.setBodyType(R.RigidBodyType.Dynamic, true); fwdOf(this.heading, _a).multiplyScalar(this.speed); this.body.setLinvel({ x: _a.x, y: 0, z: _a.z }, true); }
  }
  teleport(x, z, h = this.heading, y = null) {
    if (this.dead) return;
    const yy = (y ?? heightAt(this.game, x, z)) + 0.05; _q.setFromEuler(_e.set(0, h, 0)); this.body.setTranslation({ x, y: yy, z }, true); this.body.setRotation(_q, true); if (!this.rail) { this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    this.cur.p.set(x, yy, z); this.cur.q.copy(_q); this.prev.p.copy(this.cur.p); this.prev.q.copy(_q); this.actor.pos.copy(this.cur.p); this.heading = this.actor.heading = h; this.v1.set(0, 0, 0); this.game.actors?.touch?.(this.actor); this.skipDv = 2; this.fallen = false; this.flooded = false;
  }
  repair(full = true) { this.hp = full ? this.def.hp : Math.min(this.def.hp, this.hp + this.def.hp * 0.5); this.burning = false; this.burnT = 0; }
  setColor(c) { this.color = c; for (const m of this.paints) m.color.set(c); }
  takeHit(hit) {
    if (this.wreck || this.dead) return; if (this.rail) this.setRail(null); this.lastHitter = hit.from || this.lastHitter; const f = hit.force || 0;
    if (hit.dir) { const k = Math.min(this.def.mass * 0.9, hit.type === 'blast' ? 900 : 160) * f / 10; this.body.applyImpulseAtPoint({ x: hit.dir.x * k, y: Math.max(0.1, hit.dir.y) * k, z: hit.dir.z * k }, { x: this.cur.p.x, y: this.cur.p.y + this.def.dims[1] * 0.6, z: this.cur.p.z }, true); }
    this.damage(hit.dmg * (hit.type === 'blast' ? 3.2 : hit.type === 'blunt' ? 0.45 : 1), hit.from); this.game.events.emit('actor:hit', { actor: this.actor, hit });
    if (this.def.style === 'horse' && this.driver && this.hp < this.def.hp * 0.4 && f > 5) this.ejectAll();
  }
  damage(n, by = null) {
    if (this.wreck || n <= 0) return; if (by) this.lastHitter = by; this.hp = Math.max(0, this.hp - n);
    if (this.hp <= 0) { if (this.def.style === 'horse' || this.type === 'bicycle' || this.type === 'seniorcar') { if (this.driver) this.ejectAll(); this.hp = this.def.style === 'horse' ? this.def.hp : 1; if (this.def.style === 'horse') { this.spookT = 5; } else this.broken = true; } else if (!this.burning) { this.burning = true; this.burnT = 4.2; if (this.driver?.kind === 'player') this.game.ui?.help?.('燃えている。[[降りろ]]。', 3); } }
  }
  explode() {
    if (this.wreck || this.dead) return; this.wreck = true; this.burning = true; this.burnT = -1; const p = _n.copy(this.cur.p); p.y += 0.7; this.siren(false); this.horn(false); if (this.rail) this.setRail(null);
    for (const s of this.seats) if (s) { const dir = this.sys.rng; this.exit(s.actor, { force: new V(dir.sym(4), 9 + dir.next() * 3, dir.sym(4)).add(this.actor.vel) }); }
    this.actor.alive = false; const m = this.def.mass, sc = clamp(m / 1200, 0.45, 1.7), r = this.sys.rng; this.body.applyImpulse({ x: r.sym(1.5) * m, y: m * (this.def.mass > 3000 ? 3 : 6.5), z: r.sym(1.5) * m }, true); const I = this.rig.I; this.body.applyTorqueImpulse({ x: r.sym(2.6) * I.x, y: r.sym(1.5) * I.y, z: r.sym(2.6) * I.z }, true);
    if (this.game.combat?.explode) this.game.combat.explode(p, 5.5 * Math.sqrt(sc), 60, 13, this.lastHitter, { source: this.actor, scale: sc }); else this.game.fx?.burst?.('explosion', p, { scale: sc });
    this.sys.batch?.release(this.parts); const char = (mm) => { const c = mm.clone(); c.color.multiplyScalar(0.07); c.roughness = 0.95; c.metalness = 0; if (c.emissive) c.emissive.setRGB(0, 0, 0); return c; }; const cache = new Map(); this.model.traverse((n) => { if (n.isMesh) { const one = (mm) => { if (!cache.has(mm)) cache.set(mm, char(mm)); return cache.get(mm); }; n.material = Array.isArray(n.material) ? n.material.map(one) : one(n.material); } });
    this.wreckT = 45; this.game.events.emit('vehicle:destroyed', { v: this, by: this.lastHitter });
  }
  /** 馬の跳躍・婆疾風の小ジャンプ */
  jump() { if (!this.def.jump || this.rig.grounded < 2 || this.jumpCd > 0) return false; this.jumpCd = 0.7; const v = this.body.linvel(); this.body.setLinvel({ x: v.x, y: this.def.jump, z: v.z }, true); this.game.audio?.play?.('hoof', { pos: this.actor.pos }); return true; }
  get upright() { return this.rig.up.y > 0.4; }
  rightSelf() { const p = this.cur.p, y = Math.max(p.y, heightAt(this.game, p.x, p.z)); _q.setFromEuler(_e.set(0, this.heading, 0)); this.body.setTranslation({ x: p.x, y: y + 0.35, z: p.z }, true); this.body.setRotation(_q, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.fallen = false; this.upT = 0; this.skipDv = 3; }

  // ---- 毎ステップ
  update(dt) {
    this.t += dt; this.ctlT += dt; if (this.jumpCd > 0) this.jumpCd -= dt; const d = this.def, g = this.game;
    if (this.rail) { this._rail(dt); return; }
    const c = this.controls, idle = this.ctlT > 0.5; if (idle) { c.throttle = c.brake = c.steer = 0; c.handbrake = c.boost = false; }
    if (this.wreck) { this.wreckT -= dt; this._fire(dt); if (this.body.isSleeping()) return; }
    if (this.spookT > 0) { this.spookT -= dt; c.throttle = 1; c.steer = Math.sin(this.t * 1.7) * 0.5; c.brake = 0; if (this.body.isSleeping()) this.body.wakeUp(); }
    else if (idle && this.body.isSleeping() && !this.burning) { this.speed = 0; return; }
    // ブースト残量
    const B = d.boost; let bo = c.boost && !!B; if (B?.max) { if (bo && this.boost > 0.02) this.boost = Math.max(0, this.boost - dt / B.max); else { bo = false; this.boost = Math.min(1, this.boost + dt * B.regen / B.max); } } this.boosting = bo && c.throttle > 0; const cb = c.boost; c.boost = this.boosting;
    const m = this._mods ||= {}; m.dead = this.wreck || this.flooded || this.fallen || this.broken || (idle && !(this.spookT > 0)); m.park = idle && !this.wreck; m.fallen = this.fallen; m.top = this.hp < d.hp * 0.25 && d.style !== 'horse' ? 0.6 : 1;
    const wb = this.rig.wheels[0].body; this.onDeck = !!wb && wb.isValid() && !wb.isFixed();
    this.rig.step(dt, c, m); c.boost = cb; this.speed = this.rig.speed;
    if (this.spookT > 0 && this.spookT < 0.1) this.spookT = 0;
    this._water(dt); this._people(dt); this._breaks(dt); this._fx(dt); this._fire(dt); this._recover(dt);
    const lv = this.body.linvel(); this.v1.set(lv.x, lv.y - 9.81 * dt, lv.z);
    if (idle && !this.burning && this.rig.grounded === 4 && Math.hypot(lv.x, lv.y, lv.z) < 0.12) { this.restT = (this.restT || 0) + dt; if (this.restT > 0.5) { this.body.setLinvel({ x: 0, y: 0, z: 0 }, false); this.body.setAngvel({ x: 0, y: 0, z: 0 }, false); this.body.sleep(); } } else this.restT = 0;
  }
  _rail(dt) {
    const r = this.rail, p = this.cur.p, c = this.controls; this.speed = approach(this.speed, r.speed || 0, 4 * dt); let h = this.heading;
    if (r.path?.length) { let q = r.path[r.i]; if (q && Math.hypot(q.x - p.x, q.z - p.z) < Math.max(3, this.speed * 0.6)) { r.i++; if (r.i >= r.path.length) { if (r.loop) r.i = 0; else { r.speed = 0; r.i = r.path.length - 1; r.done = true; } } q = r.path[r.i]; } if (q && !r.done) h = turnToward(h, headingOf(q.x - p.x, q.z - p.z), 1.4 * dt * Math.max(0.3, this.speed / 6)); }
    else if (r.heading != null) h = turnToward(h, r.heading, 1.6 * dt); else h -= clamp(c.steer, -1, 1) * Math.min(1.2, this.speed / 6) * dt;
    this.heading = h; const x = p.x + Math.sin(h) * this.speed * dt, z = p.z + Math.cos(h) * this.speed * dt, L = this.def.dims[2] * 0.35, y = heightAt(this.game, x, z), yf = heightAt(this.game, x + Math.sin(h) * L, z + Math.cos(h) * L), yb = heightAt(this.game, x - Math.sin(h) * L, z - Math.cos(h) * L);
    const yy = Math.max(y, (yf + yb) / 2); _q.setFromEuler(_e.set(-Math.atan2(yf - yb, 2 * L), h, 0, 'YXZ')); _e.order = 'XYZ'; this.body.setNextKinematicTranslation({ x, y: yy, z }); this.body.setNextKinematicRotation(_q); for (const w of this.rig.wheels) { w.spin += this.speed / w.r * dt; w.y = 0; }
    this._people(dt);
  }
  /** 四隅の浮力。水が入るにつれ浮きが失われて沈む。流れに運ばれ、エンジンは止まる */
  _water(dt) {
    const g = this.game, p = this.cur.p, wy = waterAt(g, p.x, p.z), H = this.def.dims[1], horse = this.def.style === 'horse'; const dep = wy == null ? 0 : wy - p.y; this.depth = dep;
    if (dep < 0.06) { if (dep <= 0) { this.fillK = Math.max(0, (this.fillK || 0) - dt * 0.12); if (this.flooded) { this.floodT = (this.floodT || 0) + dt; if (this.floodT > 3) this.flooded = false; } } return; } this.floodT = 0;
    const lv = this.body.linvel(), sp = Math.hypot(lv.x, lv.z), k = clamp(dep / H, 0, 1), F = this._flow ||= { x: 0, z: 0 }; g.world?.waterFlowAt?.(p.x, p.z, F); const dr = 1 - Math.exp(-(0.5 + 3.4 * k) * Math.min(1, k * 2.2) * dt * (1 + sp * 0.12)), fl = clamp(dep / (H * 0.35), 0, 1);
    this.body.setLinvel({ x: lv.x + (F.x * fl - lv.x) * dr, y: lv.y * Math.exp(-2.6 * k * dt), z: lv.z + (F.z * fl - lv.z) * dr }, true); if (dep > H * 0.3) { const w = this.body.angvel(), e = Math.exp(-1.5 * k * dt); this.body.setAngvel({ x: w.x * e, y: w.y * e, z: w.z * e }, true); }
    if (dep > H * 0.45) this.fillK = Math.min(1, (this.fillK || 0) + dt / (this.def.style === 'car' ? 11 : 2.5)); const lift = horse ? 1.25 : 1.75 - 1.25 * (this.fillK || 0), m = this.def.mass * 9.81 * lift * dt / 4, hx = this.def.dims[0] * 0.42, hz = this.def.dims[2] * 0.4;
    if (dep > H * 0.12) for (let i = 0; i < 4; i++) { _a.set(i & 1 ? hx : -hx, 0, i & 2 ? hz : -hz).applyQuaternion(this.cur.q).add(p); const y = waterAt(g, _a.x, _a.z) ?? wy, s = clamp((y - _a.y - H * 0.08) / (H * 0.8), 0, 1); if (s > 0) this.body.applyImpulseAtPoint({ x: 0, y: m * s * (i & 2 && !horse ? 0.93 : 1.05), z: 0 }, { x: _a.x, y: _a.y, z: _a.z }, true); }
    if (sp > 1.2 && dep < H && (this.splT = (this.splT || 0) - dt) < 0) { this.splT = 0.045; fwdOf(this.heading, _b); const s = (this.splS = -(this.splS || 1)), L = this.def.dims[2] * 0.36, w = this.def.dims[0] * 0.5; _a.copy(p).setY(wy + 0.04).addScaledVector(_b, L); _a.x += this.rig.left.x * w * s; _a.z += this.rig.left.z * w * s; _d.copy(_b).multiplyScalar(0.5); _d.x += this.rig.left.x * s * 0.9; _d.z += this.rig.left.z * s * 0.9; _d.y = 0.5; g.fx?.burst?.('water', _a, { scale: clamp(sp / 8, 0.25, 1.7) * (0.45 + this.def.dims[0] * 0.4), dir: _d }); if ((this.splA = (this.splA || 0) - 0.045) < 0 && sp > 4) { this.splA = 0.5; g.audio?.play?.('splash', { pos: this.actor.pos, vol: clamp(sp / 16, 0.15, 0.6) }); } }
    if (this.flooded && dep > H * 0.5 && dep < H * 1.6 && (this.bubT = (this.bubT || 0) - dt) < 0) { this.bubT = 0.22; _a.copy(p).setY(wy + 0.03); _a.x += Math.sin(this.t * 7) * hx; _a.z += Math.cos(this.t * 5) * hz; g.fx?.burst?.('spray', _a, { scale: 0.3 }); }
    if (dep > H * 0.45 && !horse && !this.flooded) { this.flooded = true; if (this.driver?.kind === 'player') g.ui?.subtitle?.('エンジンが[[溺れた]]。', { who: 'ウメ', sec: 2.5, priority: 3 }); }
    if (dep > H * 0.8 && this.driver && !horse) { for (const s of this.seats) if (s) { const q = _c.copy(p).clone(); q.y = wy - 0.9; q.x += this.rig.left.x * (this.def.dims[0] / 2 + 0.6); q.z += this.rig.left.z * (this.def.dims[0] / 2 + 0.6); this.exit(s.actor, { pos: q }); } }
  }
  /** 人をはねる */
  _people(dt) {
    const g = this.game, sp = Math.hypot(this.actor.vel.x, this.actor.vel.z); if (sp < 1.6) return; const [w, h, l] = this.def.dims, p = this.cur.p; const L = g.actors?.query?.(p.x, p.z, l / 2 + 2 + sp * dt * 3, null, _out) || _out; if (!L.length) return; _q.copy(this.cur.q).invert();
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (a.kind === 'vehicle' || a.kind === 'prop' || a.inVehicle || a.down || a.hidden || a.phase) continue; if (Math.abs(a.pos.y - p.y) > h) continue;
      _a.copy(a.pos).sub(p).applyQuaternion(_q); const ex = w / 2 + a.radius * 0.8, ez = l / 2 + a.radius * 0.7 + sp * dt * 2; if (Math.abs(_a.x) > ex || Math.abs(_a.z) > ez) continue;
      _b.copy(this.actor.vel); if (a.vel) _b.sub(a.vel); _c.copy(a.pos).sub(p).setY(0).normalize(); const cl = _b.x * _c.x + _b.z * _c.z; if (cl < 1.6) continue; if (a._vhT > g.time.t) continue;
      if (this.def.style === 'horse' && a.kind === 'animal') continue; a._vhT = g.time.t + 0.7; const s = Math.hypot(_b.x, _b.z), heavy = clamp(Math.sqrt(this.def.mass / 700), 0.4, 1.5);
      const harv = this.def.harvest && _a.z > 0; _d.copy(_b).setY(0).normalize(); if (s < 3.2 && !harv) { a.takeHit?.({ dmg: 2, dir: _d.clone().setY(0.1), force: 2.2, from: this.driver, weapon: this.type, type: 'vehicle', soft: true }); continue; }
      _d.addScaledVector(_c, 0.35).setY(harv ? 1.7 : 0.38 + s * 0.012).normalize(); const f = harv ? 8.5 : Math.min(17, 2.5 + s * 0.72 * heavy);
      const hit = { dmg: harv ? 4 : clamp((s - 2.5) * 3.4 * heavy, 4, 85), dir: _d.clone(), force: f, from: this.driver, weapon: this.type, type: 'vehicle', ragdoll: true }; a.takeHit?.(hit);
      if (harv) { g.fx?.burst?.('rice', a.pos, { scale: 1.6 }); g.events.emit('stunt', { kind: 'harvest', value: 1 }); }
      const pl = this.driver?.kind === 'player'; g.audio?.play?.('body_hit', { pos: a.pos, vol: clamp(s / 14, 0.3, 1) }); if (pl) { g.cam?.shake?.(clamp(s / 30, 0.1, 0.5), 0.2); if (a.kind !== 'animal') g.events.emit('crime', { type: a.kind === 'police' ? 'police' : 'hitrun', pos: a.pos, severity: a.kind === 'police' ? 4 : s > 9 ? 3 : 2, by: this.driver, victim: a }); }
      const k = clamp(1 - 45 / this.def.mass * 0.6, 0.75, 1), lv = this.body.linvel(); if (!this.rail) this.body.setLinvel({ x: lv.x * k, y: lv.y, z: lv.z * k }, true);
      if ((this.def.style === 'bike' || /senior/.test(this.type)) && s > 8.5 && this.driver) { this._throwRider(s * 0.6); }
    }
  }
  _throwRider(s) { const v = new V().copy(this.actor.vel).multiplyScalar(0.55); v.y = clamp(s * 0.45, 2.5, 7); this.ejectAll(v); if (this.def.style === 'bike') { this.fallen = true; } }
  _breaks(dt) {
    const W = this.game.world; if (!W?.breakAt) return; const sp = Math.abs(this.speed), pl = this.def.plough || 0; if (sp < (pl ? 0.6 : 3.2)) return; if ((this.brT = (this.brT || 0) - dt) > 0) return; this.brT = 0.05; const [w, , l] = this.def.dims; fwdOf(this.heading, _a);
    _b.copy(this.cur.p).addScaledVector(_a, Math.sign(this.speed) * (l / 2 + 0.1 + sp * 0.05)); _b.y += 0.7; const f = (sp + pl * 4) * clamp(Math.sqrt(this.def.mass / 300), 0.4, 5); W.breakAt(_b, w / 2 + 0.25, f, this.driver);
    if (this.def.harvest && this.driver) { const n = W.harvestAt?.(_b.x, _b.z, this.def.harvest * 0.55, this.driver); if (n && (this.driver === this.game.player || this.driver.kind === 'player' || this.driver === this.game.player?.actor)) { this.riceM2 = (this.riceM2 || 0) + n; if (this.riceM2 >= 60) { this.riceM2 -= 60; this.game.economy?.add?.(300, '稲刈りの手間賃'); } } const s = surfaceAt(this.game, _b.x, _b.z); if (n || s === 'paddy' || s === 'field') { _b.y -= 0.3; this.game.fx?.burst?.('rice', _b, { scale: 0.8, dir: _a }); } }
  }
  _fx(dt) {
    const g = this.game, fx = g.fx; if (!fx) return; const sp = Math.abs(this.speed); if ((this.near = this.actor.pos.distanceToSquared(g.camera.position) < 120 * 120) === false) return; this.fxT = (this.fxT || 0) + dt; const tick = this.fxT > 0.045; if (tick) this.fxT = 0;
    const R = this.rig; fwdOf(this.heading, _b);
    for (let i = 0; i < 4; i++) {
      const w = R.wheels[i]; if (!w.ground) { fx.skidEnd?.(this.id, i); continue; } if (this.def.style === 'bike' && i % 2) continue; if (this.def.style === 'horse') { if (tick && sp > 5 && !HARD.has(w.surf) && (i + (this.t * 10 | 0)) % 4 === 0) { _a.set(w.px, w.py + 0.04, w.pz); fx.burst('dust', _a, { scale: 0.45 }); } continue; }
      const loose = !HARD.has(w.surf); _a.set(w.px, w.py + 0.02, w.pz);
      if (w.slip > 0.22 && sp > 1) { _n.set(w.nx, w.ny, w.nz); fx.skid?.(this.id, i, _a, _n, 0.1 + this.def.dims[0] * 0.05, loose ? 0.28 : 0.35 + w.slip * 0.5, w.surf); } else fx.skidEnd?.(this.id, i);
      if (tick) { if (!loose && w.slip > 0.45 && sp > 3) fx.burst('tyre', _a, { scale: 0.5 + w.slip * 0.6, dir: _b }); else if (loose && (w.slip > 0.3 || sp > 6) && i > 1) fx.burst(w.surf === 'paddy' || w.surf === 'water' || w.surf === 'mud' ? 'mud' : 'dust', _a, { scale: clamp(sp / 16, 0.3, 1.1) + w.slip * 0.5, dir: _b }); }
    }
    if (this.boosting && this.def.boost.kind === 'rocket') { _a.set(0, 0.4, -this.def.dims[2] / 2).applyQuaternion(this.cur.q).add(this.cur.p); fx.burst('jet', _a, { dir: _c.copy(_b).multiplyScalar(-1), scale: 0.6 }); }
    if (tick && !this.wreck && this.def.style !== 'horse' && this.hp < this.def.hp * 0.45) { _a.set(0, this.def.dims[1] * 0.6, this.def.dims[2] * (this.def.bed ? 0.4 : 0.36)).applyQuaternion(this.cur.q).add(this.cur.p); fx.burst(this.hp < this.def.hp * 0.2 ? 'smoke' : 'steam', _a, { scale: 0.7 }); }
  }
  _fire(dt) {
    if (!this.burning) return; const fx = this.game.fx; if ((this.smokeT -= dt) < 0 && (this.burnT > 0 || this.wreckT > 14)) { this.smokeT = 0.06; _a.set(this.sys.rng.sym(this.def.dims[0] * 0.3), this.def.dims[1] * 0.55, this.def.dims[2] * (this.wreck ? this.sys.rng.sym(0.3) : 0.33)).applyQuaternion(this.cur.q).add(this.cur.p); fx?.burst?.('fire', _a, { scale: this.wreck ? 1 : 0.8 }); if (this.sys.rng.chance(0.4)) fx?.burst?.('smoke', _a, { scale: 1.3 }); }
    if (!this.wreck) { this.burnT -= dt; if (this.burnT <= 0) this.explode(); }
  }
  _recover(dt) {
    const up = this.rig.up.y, sp = Math.hypot(this.actor.vel.x, this.actor.vel.z), dr = this.driver; const p = this.cur.p, gy = heightAt(this.game, p.x, p.z);
    if (p.y < gy - 4) { this.teleport(p.x, p.z); return; }
    if (dr && up < 0.35 && sp < 1.5) { this.upT += dt; if (this.upT > 1.1) { this.rightSelf(); this.game.audio?.play?.('thud', { pos: this.actor.pos }); } } else this.upT = 0;
    if (dr && Math.abs(this.controls.throttle) > 0.5 && Math.abs(this.speed) < 0.25 && !this._mods.dead) { this.stuckT += dt; if (this.stuckT > 2.2) { this.stuckT = 0.8; const s = Math.sign(this.controls.throttle), lv = this.body.linvel(), m = this.sys.rng.sym(1.2); this.body.setLinvel({ x: lv.x + this.rig.fwd.x * s * 1.6 + this.rig.left.x * m, y: 2.4, z: lv.z + this.rig.fwd.z * s * 1.6 + this.rig.left.z * m }, true); this.skipDv = 2; } } else this.stuckT = Math.max(0, this.stuckT - dt * 2);
  }
  lateUpdate(dt) {
    this.prev.p.copy(this.cur.p); this.prev.q.copy(this.cur.q); const g = this.game;
    if (!this.body.isSleeping() || this.rail) {
      const p = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(); this.cur.p.set(p.x, p.y, p.z); this.cur.q.set(q.x, q.y, q.z, q.w); const a = this.actor; if (this.rail) fwdOf(this.heading, a.vel).multiplyScalar(this.speed); else { a.vel.set(v.x, v.y, v.z); _a.set(0, 0, 1).applyQuaternion(this.cur.q); if (Math.abs(_a.y) < 0.95) this.heading = headingOf(_a.x, _a.z); if (this.skipDv > 0) this.skipDv--; else if (dt > 1e-4) this._impact(v); }
      a.pos.copy(this.cur.p); a.heading = this.heading;
      // 滞空の技
      if (!this.rail && this.rig.airTime > 0.35) { if (!this.wasAir) this.airZ.copy(this.cur.p); this.wasAir = this.rig.airTime; } else if (this.wasAir) { if (this.driver?.kind === 'player') { const D = Math.hypot(this.cur.p.x - this.airZ.x, this.cur.p.z - this.airZ.z); if (this.wasAir > 0.7) g.events.emit('stunt', { kind: 'jump', value: +D.toFixed(1), air: +this.wasAir.toFixed(2) }); } this.wasAir = 0; }
      if (this.driver?.kind === 'player' && Math.abs(this.speed) > 6 && this.rig.slip > 0.4 && this.rig.grounded > 2) this.driftT = (this.driftT || 0) + dt; else if (this.driftT > 0) { if (this.driftT > 1.2) g.events.emit('stunt', { kind: 'drift', value: +this.driftT.toFixed(1) }); this.driftT = 0; }
    } else this.actor.vel.set(0, 0, 0);
    for (let i = 0; i < this.seats.length; i++) { const s = this.seats[i]; if (!s) continue; s.actor.pos.copy(this.seatPos[i]).applyQuaternion(this.cur.q).add(this.cur.p); s.actor.pos.y -= 0.45; s.actor.vel?.copy?.(this.actor.vel); s.actor.heading = this.heading; }
  }
  _impact(v) {
    const dv = Math.hypot(v.x - this.v1.x, (v.y - this.v1.y) * 0.75, v.z - this.v1.z); if (dv < 1.9 || this.wreck) { this.hitWith = null; return; } const g = this.game, w = this.hitWith; this.hitWith = null; const flat = Math.hypot(v.x - this.v1.x, v.z - this.v1.z);
    const dir = _a.set(this.v1.x - v.x, 0, this.v1.z - v.z); if (dir.lengthSq() > 0.01) dir.normalize(); _q.copy(this.cur.q).invert(); const loc = _b.copy(dir).applyQuaternion(_q); const [bw, bh, bl] = this.def.dims; const tt = Math.min(bw / 2 / Math.max(0.01, Math.abs(loc.x)), bl / 2 / Math.max(0.01, Math.abs(loc.z))); loc.multiplyScalar(tt).setY(bh * 0.4); const wp = _c.copy(loc).applyQuaternion(this.cur.q).add(this.cur.p);
    const pl = this.driver?.kind === 'player'; if (w?.vehicle) this.lastHitter = w.vehicle.driver || this.lastHitter; this.damage(Math.pow(Math.max(0, dv - 1.8), 1.35) * (this.def.plough ? 1.2 : 3.4) * clamp(this.def.hp / 420, 0.35, 1.4), this.lastHitter);
    g.events.emit('vehicle:crash', { v: this, impulse: dv * this.def.mass, dv, pos: wp.clone(), other: w?.vehicle || w?.actor || null });
    if (this.near) { if (flat > 2.5) { g.fx?.burst?.('spark', wp, { scale: clamp(dv / 7, 0.4, 2), dir }); if (dv > 6.5 && this.def.style === 'car') g.fx?.burst?.('glass', wp, { scale: 1 }); } g.audio?.play?.(dv > 6 ? 'crash_big' : 'crash', { pos: wp, vol: clamp(dv / 10, 0.25, 1) }); if (flat > 4.5) this._dent(loc, dir.clone().applyQuaternion(_q), clamp((dv - 3) * 0.022, 0.03, 0.22)); }
    if (pl) { g.cam?.shake?.(clamp(dv / 16, 0.1, 1), 0.35); if (w?.vehicle?.driver && w.vehicle.driver !== this.driver && dv > 4) g.events.emit('crime', { type: w.vehicle.type === 'patrol' ? 'police' : 'property', pos: wp, severity: w.vehicle.type === 'patrol' ? 3 : 1, by: this.driver }); }
    const open = this.def.style !== 'car' || /senior/.test(this.type); if (open && flat > (this.def.style === 'horse' ? 7 : 5.6)) this._throwRider(dv); else if (!open && flat > 17 && this.driver) { const t = new V().copy(this.v1).multiplyScalar(0.5); t.y = 5; g.fx?.burst?.('glass', wp, { scale: 2 }); this.ejectAll(t); } else if (pl && dv > 8) this.seats[0]?.actor.takeHit?.({ dmg: (dv - 7) * 1.8, dir: dir.clone(), force: 0, from: null, weapon: 'crash', type: 'vehicle', soft: true });
  }
  /** 衝突点付近の頂点を凹ませる（最大4回） */
  /** へこみ。揺らぎは位置だけで決める(頂点ごとの乱数だと同じ位置の頂点が離れて板が裂ける) */
  _dent(loc, dir, amt) {
    if (this.dents >= 4 || this.def.style === 'horse' || this.game.settings.quality === 'low') return; this.dents++; const r = 0.75, r2 = r * r, ph = this.sys.rng.next() * 6.28, inv = new THREE.Matrix4(), M = new THREE.Matrix4(), p = new V(), n = new V(); this.model.updateWorldMatrix(true, true); const base = this.model.matrixWorld.clone().invert();
    this.model.traverse((o) => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return; for (let q = o; q && q !== this.model; q = q.parent) if (/^(WHEEL|SEAT|STEER)/.test(q.name)) return; M.multiplyMatrices(base, o.matrixWorld); inv.copy(M).invert(); let at = o.geometry.attributes.position; const src = at; let ch = false;
      for (let i = 0; i < src.count; i++) { p.fromBufferAttribute(at, i).applyMatrix4(M); const d2 = (p.x - loc.x) ** 2 + ((p.y - loc.y) * 0.6) ** 2 + (p.z - loc.z) ** 2; if (d2 > r2) continue; if (!ch) { ch = true; if (!o.userData.dented) { this.sys.batch?.release(this.parts, o); o.geometry = o.geometry.clone(); const f = new Float32Array(src.count * 3); for (let j = 0; j < src.count; j++) { n.fromBufferAttribute(src, j); f[j * 3] = n.x; f[j * 3 + 1] = n.y; f[j * 3 + 2] = n.z; } o.geometry.setAttribute('position', at = new THREE.BufferAttribute(f, 3)); o.userData.dented = true; } } const k = (1 - d2 / r2) * amt * (1 + 0.3 * Math.sin(p.x * 11 + ph) * Math.sin(p.y * 13 + p.z * 9 + ph)); p.addScaledVector(dir, -k).applyMatrix4(inv); at.setXYZ(i, p.x, p.y, p.z); }
      if (ch) { at.needsUpdate = true; o.geometry.boundingSphere = null; o.geometry.computeBoundingSphere(); }
    });
  }
  /** 表示距離とLOD。描画ごとに決める(物理ステップ中はカメラ位置が古い) */
  _cull() {
    const g = this.game; const f = clamp(this.actor.pos.distanceToSquared(g.camera.position) / 90000, 0, 2); this.object.visible = f < (g.settings.quality === 'low' ? 0.35 : 1.4); if (this.lodN) { const far = f * 90000 > (g.settings.quality === 'low' ? 30 * 30 : 55 * 55) * (this.lodN.visible ? 0.85 : 1); if (far !== this.lodN.visible) { this.lodN.visible = far; for (const n of this.fullN) n.visible = !far; } }
  }
  frame(al, dt) {
    const g = this.game, o = this.object; this._cull(); if (!o.visible) return; o.position.lerpVectors(this.prev.p, this.cur.p, al); o.quaternion.slerpQuaternions(this.prev.q, this.cur.q, al); const d = this.def, R = this.rig;
    if (d.style === 'bike') { const t = this.fallen || (!this.driver && this.speed < 0.5) ? (this.fallen ? 1.35 : 0.16) : clamp(-Math.atan(R.lat / 9.81) * 0.95, -0.72, 0.72) + (this.driver && Math.abs(this.speed) < 2.2 ? Math.sin(this.t * 3.1) * 0.05 : 0); this.lean = damp(this.lean, t, this.fallen ? 5 : 9, dt); this.tilt.rotation.z = this.lean; }
    else if (d.style === 'car' && this.near !== false) { const sf = /senior/.test(this.type) ? 1.6 : 1; this.lean = damp(this.lean, clamp(R.lat * 0.0035 * sf, -0.06, 0.06), 7, dt); this.tilt.rotation.z = this.lean; this.model.position.y = d.enginePower > 3 && this.driver && !this.wreck ? Math.sin(this.t * 55) * 0.0012 : 0; }
    for (const w of this.wheelN) { const k = w.k, i = k === 'FL' || k === 'F' ? 0 : k === 'FR' ? 1 : k === 'RR' ? 3 : 2, r = R.wheels[i]; const st = (d.steer.rear ? i > 1 : i < 2) && !d.tank ? (d.steer.rear ? 1 : -1) * R.steer : 0; w.n.position.y = w.y + clamp(damp(w.n.position.y - w.y, r.y, 25, dt), -0.14, 0.14); _q.setFromAxisAngle(_a.set(0, 1, 0), st); _q2.setFromAxisAngle(_a.set(1, 0, 0), r.spin % 6.2831853); w.n.quaternion.copy(_q).multiply(_q2).multiply(w.q); }
    if (this.steerN) { const bar = d.style === 'bike' || /senior/.test(this.type); _q.setFromAxisAngle(this.steerAx || _a.set(0, bar ? 1 : 0, bar ? 0 : 1), this.steerAx ? -R.steer * (bar ? 1 : 5) : bar ? -R.steer : R.steer * 5); this.steerN.quaternion.copy(this.steerQ).multiply(_q); }
    if (this.pedalN) { this.pedalN.rotation.x = R.wheels[2].spin * 0.42 % 6.2831853; }
    if (d.style === 'horse') this._horse(dt);
    for (const s of this.seats) if (s?.character?.root && s.character.root.parent === this.tilt) { const r = s.character.root, h = s.character.bone?.('hips'); if (h) { h.getWorldPosition(_a); r.worldToLocal(_a); _a.multiplyScalar(r.scale.x); const sp = this.seatPos[s.seat]; const ty = sp.y + 0.09 + (d.style === 'horse' ? this.model.position.y : 0) - _a.y, tz = sp.z - _a.z; const k = s.fresh++ < 3 ? 1 : 1 - Math.exp(-14 * dt); r.position.x = sp.x; r.position.y += (ty - r.position.y) * k; r.position.z += (tz - r.position.z) * k; } }
    this._lamps(al);
  }
  /** 馬の脚: 蹄の行き先を先に決め、2本の骨(腿・膝下)をそこへ曲げる。着いている間の蹄は速さと同じだけ後ろへ動くので地面を滑らない */
  _horse(dt) {
    const v = this.speed, a = Math.abs(v), air = !this.rail && this.rig.grounded === 0 && this.rig.airTime > 0.06, O = this.object, M = this.model, sm = (x, p, q) => { x = clamp((x - p) / (q - p), 0, 1); return x * x * (3 - 2 * x); };
    if (this.lodN?.visible) return; const wt = sm(a, 1.9, 3.2), wg = sm(a, 6, 8.5), on = sm(a, 0.08, 0.7), T = (0.34 + 0.24 * Math.min(a, 2)) * (1 - wt) + (0.80 + 0.1 * wg) * wt, duty = 0.62 - 0.24 * wt - (0.18 + 0.08 * clamp((a - 8) / 9, 0, 1)) * wg;
    if (!air) this.gait = (this.gait + v * duty / T * dt) % 1; const g = this.gait, G = g * 6.2831853, L = this.air2 = damp(this.air2 || 0, air ? 1 : 0, 10, dt), trot = wt * (1 - wg), k0 = on * (1 - L);
    const my = M.position.y = -k0 * (0.012 + 0.018 * wt + 0.012 * wg) + k0 * (trot * -0.02 * Math.cos(2 * G - 0.12 * 12.5) + wg * 0.03 * Math.cos(G - 5.0)), rx = M.rotation.x = k0 * wg * 0.035 * Math.sin(G + 0.9), c = Math.cos(rx), s = Math.sin(rx);
    const flat = Math.abs(heightAt(this.game, O.position.x, O.position.z) - O.position.y) < 0.3;
    if (!(Math.abs(O.position.x - this.rlx) + Math.abs(O.position.z - this.rlz) < 0.4)) { this.rlx = O.position.x; this.rlz = O.position.z; this.rl = roadLift(this.game, this.rlx, this.rlz); }
    for (const l of this.legN) {
      const n = l.n, F = l.k[0] === 'F', R = l.k[1] === 'R'; if (l.kn === undefined) { l.z = n.position.z; const nm = 'SHIN_' + l.k; let k = n.children.find((q) => q.name === nm); if (!k && (k = n.parent.children.find((q) => q.name === nm))) n.attach(k); l.kn = k || null; if (k) { const hy = -(l.y + k.position.y), hz = F ? 0.075 : 0.13; l.kq = k.quaternion.clone(); l.L1 = Math.hypot(k.position.y, k.position.z); l.L2 = Math.hypot(hy, hz); l.f1 = Math.atan2(k.position.z, -k.position.y); l.f2 = Math.atan2(hz, -hy); l.x = n.position.x + k.position.x; l.hz = l.z + k.position.z + hz; } l.gy = 0; l.tl = 0; }
      const ph = F ? (R ? 0.75 + 0.25 * wt - 0.45 * wg : 0.25 + 0.25 * wt - 0.1 * wg) : R ? 0.5 - 0.35 * wg : 0; let p = (g - ph) % 1; if (p < 0) p += 1;
      if (!l.kn) { _q.setFromAxisAngle(_a.set(1, 0, 0), -Math.cos(p * 6.2831853) * 0.4 * on); n.quaternion.copy(l.q).multiply(_q); continue; }
      let z, y = 0; if (p < duty) z = T * (0.5 - p / duty); else { const u = (p - duty) / (1 - duty), m = -Math.min((1 - duty) / duty, 0.7); z = T * (-0.5 + u * u * (3 - 2 * u) + m * u * (2 * u - 1) * (u - 1)); y = Math.sin(Math.PI * u) * ((F ? 0.10 : 0.07) + (F ? 0.10 : 0.07) * wt + (F ? 0.12 : 0.13) * wg); }
      z *= on; y *= on; z += ((F ? 0.16 : -0.30) - z) * L; y += ((F ? 0.34 : 0.16) - y) * L; const zs = clamp(z * 0.25, -0.12, 0.12);
      // 蹄の真下の地面(路面は高さ場より少し上に描かれる)
      _a.set(l.x, 0, l.hz + z).applyQuaternion(O.quaternion).add(O.position); let d = 0; if (flat && !air) { d = heightAt(this.game, _a.x, _a.z) - _a.y; d += this.rl; d = clamp(d, -0.2, 0.25); } l.gy += (d - l.gy) * Math.min(1, dt * 25); y += l.gy + 0.065 * Math.abs(Math.sin(l.tl)) * on;   // 傾いた分は蹄の縁で立つ
      const wy = y - my, wz = l.hz + z, ty = wy * c + wz * s, tz = wz * c - wy * s; let py = l.y; const pz = l.z + zs, dz = tz - pz, mx = (l.L1 + l.L2) * 0.9985, need = Math.sqrt(Math.max(0.01, mx * mx - dz * dz)); if (py - ty > need) py = Math.max(l.y - 0.09, ty + need);
      const dy = py - ty, D = clamp(Math.hypot(dy, dz), 0.45, mx), f = Math.atan2(dz, dy), al = Math.acos(clamp((l.L1 * l.L1 + D * D - l.L2 * l.L2) / (2 * l.L1 * D), -1, 1)), f1 = f + (F ? al : -al), f2 = Math.atan2(D * Math.sin(f) - l.L1 * Math.sin(f1), D * Math.cos(f) - l.L1 * Math.cos(f1)), t1 = l.f1 - f1;
      l.tl = f2 - l.f2;
      n.position.y = py; n.position.z = pz; _a.set(1, 0, 0); n.quaternion.copy(l.q).multiply(_q.setFromAxisAngle(_a, t1)); l.kn.quaternion.copy(l.kq).multiply(_q.setFromAxisAngle(_a, l.f2 - f2 - t1));
    }
    const N = this.horseN; if (!N) return; _a.set(1, 0, 0); const nod = k0 * ((1 - wt) * 0.045 * Math.sin(2 * G) + trot * 0.015 * Math.sin(2 * G) + wg * 0.07 * Math.sin(G - 0.6)), low = on * (0.03 + 0.16 * wg);
    if (N.NECK) N.NECK.n.quaternion.copy(N.NECK.q).multiply(_q.setFromAxisAngle(_a, nod + low)); if (N.HEAD) N.HEAD.n.quaternion.copy(N.HEAD.q).multiply(_q.setFromAxisAngle(_a, -(nod + low) * (N.NECK ? 0.7 : 0)));
    if (N.TAIL) { N.TAIL.n.quaternion.copy(N.TAIL.q).multiply(_q.setFromAxisAngle(_a, on * (0.08 * wt + 0.55 * wg + 0.07 * Math.sin(G - 1)))); N.TAIL.n.quaternion.multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), Math.sin(this.t * 1.3) * 0.05 + 0.06 * on * Math.sin(G))); }
  }
  _lamps() {
    const g = this.game, night = (g.sky?.daylight ?? 1) < 0.35 || g.sky?.weather === 'fog'; this.lights = !!this.driver && night && !this.wreck; const fx = g.fx; if (!fx?.glow) return; const br = this.driver && (this.controls.brake > 0.1 || this.controls.handbrake || (this.controls.throttle < 0 && this.speed > 0.5));
    if ((this.lights || br) && this.near !== false && !this.wreck) { _b.copy(g.camera.position).sub(this.object.position).normalize(); fwdOf(this.heading, _c); const fc = _b.x * _c.x + _b.z * _c.z; for (const l of this.lampN) { if (l.head ? !this.lights || fc < -0.1 : fc > 0.2) continue; _a.copy(l.p).applyQuaternion(this.tilt.quaternion).applyQuaternion(this.object.quaternion).add(this.object.position); const f = Math.max(0, fc); if (l.head) { const lo = g.settings.quality === 'low' ? 0.40 : 0.70, z = this.def.dims[0] < 0.9 ? 0.7 : 1; fx.glow(_a, (0.20 + f * 0.10) * z, lo, 0.93 * lo, 0.78 * lo, 0.55 + 0.35 * f); } else { fx.glow(_a, br ? 0.26 : 0.18, 1, 0.08, 0.04, br ? 0.8 : 0.4); } } }
    if (this.sirenOn) { const h = this.def.dims[1] + 0.1, k = Math.sin(this.t * 11), w = 0.42; for (const s of [-1, 1]) { const on = Math.max(0, k * s); if (on < 0.05) continue; _a.set(s * w, h, -0.05).applyQuaternion(this.object.quaternion).add(this.object.position); fx.glow(_a, 0.22 + on * 0.16, 1, 0.06, 0.04, on * 0.8); } }
  }
  dispose() {
    for (const s of this.seats) if (s) this.exit(s.actor, { silent: true }); this.horn(false); this.siren(false); for (let i = 0; i < 4; i++) this.game.fx?.skidEnd?.(this.id, i); PH.removeBody(this.body); this.sys.batch?.release(this.parts); this.object.removeFromParent(); for (const m of this.paints) m.dispose(); this.game.actors?.remove(this.actor); this.dead = true; this.actor.alive = false;
  }
}

export default (game) => {
  const list = [], tp = []; let tk = 0;
  /** 樹・塀・柵などの当たり判定は、主人公と走っている車のまわりだけ */
  const staticTick = (now = false) => { if (!api.statics || (!now && ++tk % 6)) return; let n = 0; tp[n++] = game.player?.actor?.pos || game.data.pois?.spawn || { x: 0, z: 0 }; for (const v of list) if (!v.rail && (v.driver || !v.body.isSleeping())) tp[n++] = v.cur.p; api.statics.update(tp, n); };
  const api = {
    name: 'vehicles', order: 100, list, staticTick, defs: {}, seq: 0, Vehicle,
    async init() {
      PH = game.physics; api.game = game; api.rng = game.rng.stream('vehicles'); api.defs = game.data.vehicles || {}; game.vehicles = api; const G = await loadGroup(game, 'vehicles'); if (G?.scene && game.scene) { api.batch = createCarBatches(game); api.batch.init(G.scene); } await loadGroup(game, 'props'); api.statics = streamStatics(PH); staticTick(true);
      PH.onContactForce(({ a, b }) => { if (a?.vehicle) a.vehicle.hitWith = b; if (b?.vehicle) b.vehicle.hitWith = a; });
      const L = api.beam = new THREE.SpotLight(0xfff0d2, 0, 55, 0.46, 0.95, 1.25); L.castShadow = false; game.scene.add(L, L.target);
      if (!game.world?.heightAt && !game.world?.ground) { PH.addStaticBox({ x: 0, y: -0.5, z: 0, hx: 600, hy: 0.5, hz: 600 }, 'ground'); const g = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ color: '#7d8a5e', roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; const gr = new THREE.GridHelper(400, 100, '#55603f', '#69764c'); gr.position.y = 0.01; const hl = new THREE.HemisphereLight(0xcfe4ff, 0x77806a, 1.6), sun = new THREE.DirectionalLight(0xfff2dd, 2.6); sun.position.set(40, 80, 30); game.scene.add(g, gr, hl, sun); game.scene.background ||= new THREE.Color('#a9c8e6'); }
    },
    reset() { for (const v of list.slice()) api.despawn(v); },
    spawn(type, o = {}) { const d = api.defs[type]; if (!d) { console.warn('[vehicles] unknown type', type); return null; } const v = new Vehicle(api, type, o); list.push(v); return v; },
    despawn(v) { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); if (v && !v.dead) v.dispose(); },
    nearest(x, z, r = 30, filter = null) { let b = null, bd = r * r; for (const v of list) { const d = (v.actor.pos.x - x) ** 2 + (v.actor.pos.z - z) ** 2; if (d < bd && (!filter || filter(v))) { bd = d; b = v; } } return b; },
    /** 乗り降り用: 車体表面までの距離で選ぶ */
    nearestEnterable(p, r = 1.7) { let b = null, bd = r; for (const v of list) { if (v.wreck || v.burning || v.noEnter) continue; _a.copy(p).sub(v.cur.p); if (Math.abs(_a.y) > 2.2 || _a.lengthSq() > 64) continue; _a.applyQuaternion(_q.copy(v.cur.q).invert()); const dx = Math.max(0, Math.abs(_a.x) - v.def.dims[0] / 2), dz = Math.max(0, Math.abs(_a.z) - v.def.dims[2] / 2), D = Math.hypot(dx, dz); if (D < bd) { bd = D; b = v; } } return b; },
    update(dt) { staticTick(); for (let i = list.length - 1; i >= 0; i--) { const v = list[i]; v.update(dt); if (v.wreck && v.wreckT < 0 && !v.persistent && v.actor.pos.distanceToSquared(game.camera.position) > 60 * 60) api.despawn(v); } },
    lateUpdate(dt) { for (const v of list) v.lateUpdate(dt); },
    frame(al, dt) {
      for (const v of list) v.frame(al, dt); if (api.batch) { for (const v of list) { if (!v.parts.length) continue; const on = v.object.visible && !v.lodN.visible; if (on) v.object.updateMatrixWorld(true); api.batch.sync(v.parts, on); } api.batch.frame(); } const v = game.player?.vehicle, L = api.beam; const on = v?.lights && v.def.style !== 'horse'; L.intensity = damp(L.intensity, on ? 420 : 0, 8, dt); if (on) { fwdOf(v.heading, _a); L.position.copy(v.object.position).addScaledVector(_a, v.def.dims[2] / 2 + 0.1); L.position.y += (v.def.light?.y || 0.7) + 0.15; L.target.position.copy(L.position).addScaledVector(_a, 12); L.target.position.y -= 1.9; }
    },
    dispose() { for (const v of list.slice()) api.despawn(v); },
  };
  game.vehicles = api; return api;
};
void wrap;
