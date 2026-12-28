// 住民1人。物理ボディは持たず、ナビ格子＋近傍回避で動く。被弾・気絶・起き上がり・通報・戦闘・乗車。
import * as THREE from 'three';
import { propModel } from '../player/models.js';
import { floorAt, heightAt, waterAt } from '../player/util.js';
import { wrapAngle, headingTo, damp } from './nav.js';
import { Report } from './wanted_core.js';
import { npcProp } from './props.js';
const _sq = new THREE.Quaternion(), _sr = new THREE.Quaternion(), V = THREE.Vector3, _a = new V(), _b = new V(), _q = [], TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const OLD = new Set(['jiji', 'baba']);
const WEAPON = { cane: { clip: 'swing', dmg: 9, force: 4, range: 1.7, at: 0.3, cool: 1.2 }, daikon: { clip: 'swing', dmg: 10, force: 6, range: 1.6, at: 0.32, cool: 1.3 }, umbrella: { clip: 'swing', dmg: 11, force: 5, range: 1.8, at: 0.28, cool: 1.0 }, kuwa: { clip: 'swing2h', dmg: 17, force: 9.5, range: 2.0, at: 0.42, cool: 1.9 }, baton: { clip: 'swing', dmg: 8, force: 3, range: 1.6, at: 0.28, cool: 1.2 }, shield: { clip: 'kick', dmg: 9, force: 9, range: 1.5, at: 0.3, cool: 1.8 }, fist: { clip: 'punch1', dmg: 6, force: 2.5, range: 1.3, at: 0.22, cool: 1.15 } };
/** act → 動き。loop:繰り返すclip, held:持ち物, every:時々のonShot */
export const ACTS = {
  idle: { loop: 'idle' }, stand: { loop: 'idle', every: ['idle2', 9] }, gossip: { loop: 'talk', alt: 'talk2', pair: true, talk: 'gossip' }, sit: { loop: 'sit', seat: true }, eat: { loop: 'eat' }, phone: { loop: 'phone', held: 'phone' }, farm: { loop: 'farm', held: 'kuwa', roam: 5, every: ['pull', 16], talk: 'farm' }, work: { loop: 'idle', every: ['pickup', 5], roam: 2.5 }, sweep: { loop: 'farm', held: 'broom', speed: 0.55, roam: 5 },
  taiso: { loop: 'taiso', talk: 'taiso' }, dance: { loop: 'dance' }, gateball: { loop: 'idle', every: ['swing2h', 6], held: 'mallet', roam: 3 }, pray: { loop: 'idle', every: ['bow', 4] }, watch: { loop: 'idle', every: ['cheer', 11], talk: 'race' }, carry: { loop: 'carry_idle', held: 'daikon', roam: 9, move: 'carry_walk' }, wait: { loop: 'idle', every: ['idle2', 7], talk: 'bus' }, walk: { wander: true }, guard: { loop: 'idle' },
};

export class NPC {
  constructor(sys, arch, o = {}) {
    const game = this.game = sys.game; this.sys = sys; this.arch = arch; this.uid = ++sys.seq; this.seed = o.seed ?? this.uid * 13; this.name = o.name || ''; this.villager = o.villagerData || null; this.persistent = !!o.persistent; this.ambient = !!o.ambient; this.rng = sys.rng;
    const t = this.trait = { brave: 0.3, phone: 0.5, nosy: 0.4, strong: 0, power: 1, ...(o.trait || this.villager?.trait || {}) }; const police = arch === 'police' || arch === 'riot';
    if (police) { t.brave = 1; t.phone = 1; } this.police = police;
    const hp = o.hp || t.hp || (arch === 'riot' ? 130 : police ? 90 : arch === 'worker' || arch === 'wakamono' ? 75 : 60);
    this.character = sys.acquire(arch, this.seed, o.variant); const ch = this.character;
    this.actor = { kind: police ? 'police' : 'npc', pos: new V(o.x || 0, 0, o.z || 0), vel: new V(), heading: o.heading || 0, radius: 0.3, height: ch.height || 1.62, hp, maxHp: hp, alive: true, down: false, faction: o.faction || (police ? 'police' : 'village'), name: this.name, owner: this, ally: !!o.ally, takeHit: (h) => this.takeHit(h), push: (x, z) => this.pushed(x, z) };
    const p = this.actor.pos; p.y = o.y ?? floorAt(game, p.x, heightAt(game, p.x, p.z), p.z, 1.5, 4); this.gy = p.y; this.prev = p.clone(); this.cur = p.clone(); this.prevH = this.actor.heading;
    this.path = []; this.pi = 0; this.speed = 0; this.want = 0; this.run = false; this.mode = 'walk'; this.stuck = 0; this.thinkT = (this.uid % 12) / 60; this.t = 0; this.pushV = new V(); this.report = new Report(); this.vehicle = null; this.busyT = 0; this.cd = {}; this.actT = 0; this.clip = null; this.sayT = 0; this.stunT = 0; this.atkT = 0; this.animAcc = 0; this.lod = -1; this.mem = { lastHit: null }; this.home = { x: p.x, z: p.z, heading: this.actor.heading }; this.walkSpeed = (OLD.has(arch) ? 0.95 : 1.3) + (this.uid % 5) * 0.05; this.runSpeed = o.runSpeed || (t.strong ? 5.6 : OLD.has(arch) ? 3.6 : police ? 5.7 : 5.0);
    game.scene.add(ch.root); ch.root.visible = true; ch.root.position.copy(p); ch.root.rotation.set(0, this.actor.heading, 0); game.actors?.add(this.actor);
    this.behavior = null; this.bo = {}; this.base = { b: o.behavior || 'idle', o: o.bo || o }; this.setBehavior(this.base.b, this.base.o); if (o.weapon || t.weapon && o.armed) this.setWeapon(o.weapon || t.weapon);
  }
  get archetype() { return this.arch; } get down() { return this.actor.down; } get pos() { return this.actor.pos; } get heading() { return this.actor.heading; }
  get weaponDef() { return WEAPON[this.weapon] || WEAPON.fist; }

  // ---- 命令
  setBehavior(b, opts = {}) {
    if (this.gone) return; if (!BEH[b] && !ACTS[b]) b = 'idle'; if (b !== 'report' && this.report.active) this.report.stop();
    this.behavior = b; this.bo = opts || {}; this.bt = 0; this.duet = null; this.talkT = 0; this.clip = null; this.onArrive = null; this.stop(); if (b !== 'cower' && b !== 'handsup') this.held && !this.weapon && this.hold(null); if (b === 'attack') { this.target = opts.target || this.game.player?.actor; if (!this.weapon && this.trait.weapon) this.setWeapon(this.trait.weapon); } else if (b !== 'guard' && b !== 'follow') this.target = null; this._enter?.();
  }
  /** 一時的に別の行動をとり、sec 後に元へ戻る */
  react(b, sec, opts = {}) { if (!this.saved) this.saved = { b: this.behavior, o: this.bo }; const s = this.saved; this.setBehavior(b, opts); this.saved = s; this.reactT = sec; }
  calm() { const s = this.saved; this.saved = null; this.reactT = 0; if (s) this.setBehavior(s.b, s.o); else this.setBehavior(this.base.b, this.base.o); }
  goTo(x, z, { run = false, onArrive = null, direct = false } = {}) {
    this.run = run; this.want = run ? this.runSpeed : this.walkSpeed; this.goal = { x, z }; this.onArrive = onArrive; const p = this.actor.pos;
    if (direct || (Math.hypot(x - p.x, z - p.z) < 22 && this.sys.grid?.clear(p.x, p.z, x, z, 30))) { this.path = [[x, z]]; this.pi = 0; this.wait = false; } else { this.wait = true; this.sys.requestPath(this, x, z); }
    return onArrive ? this : new Promise((r) => { this.onArrive = r; });
  }
  stop() { this.path = []; this.pi = 0; this.want = 0; this.goal = null; this.wait = false; }
  arrived() { return !this.wait && this.pi >= this.path.length; }
  face(t) { this.faceT = t || null; }
  follow(a, opts = {}) { this.setBehavior('follow', { target: a, ...opts }); this.target = null; }
  setWeapon(w) { this.weapon = w && WEAPON[w] ? w : null; this.hold(this.weapon); }
  hold(id) { if (this.heldId === id) return; if (this.held) { this.character.detach?.(this.held); this.held.removeFromParent(); this.held = null; } this.heldId = id || null; if (!id) return; const g = new THREE.Group(), own = npcProp(id), m = own || propModel(id); g.add(m); const ch = this.character; if (ch.gripBasis) g.quaternion.copy(ch.gripBasis); if (ch.gripPos) g.position.copy(ch.gripPos); if (id === 'cane') { m.rotation.x = Math.PI; m.position.y = 0.78; } if (id === 'kuwa') m.position.y = -0.35; ch.attach?.(id === 'shield' ? 'handL' : 'handR', g); this.held = g; }
  say(text, sec = 0, { force = false, far = 26 } = {}) {
    if (!text || (!force && this.sayT > 0)) return false; const p = this.game.player?.actor?.pos; if (p && p.distanceToSquared(this.actor.pos) > far * far) return false;
    if (ME[this.arch] && text.includes('わし')) text = text.replaceAll('わし', ME[this.arch]); sec ||= clamp(1.4 + text.length * 0.09, 1.8, 6); this.sayT = sec; this.lastText = text; this.character.setTalking?.(true); this.game.events.emit('npc:say', { npc: this, text, sec, name: this.name }); return true;
  }
  teleport(x, z, h = this.actor.heading) { const p = this.actor.pos; if (this.vehicle) this.leaveVehicle(); p.set(x, floorAt(this.game, x, heightAt(this.game, x, z), z, 1.5, 4), z); this.gy = p.y; this.prev.copy(p); this.cur.copy(p); this.actor.heading = this.prevH = h; this.stop(); this.game.actors?.touch?.(this.actor); }

  // ---- 乗り物
  enterVehicle(v, seat = null) {
    if (!v || this.down || this.vehicle) return false; const s = seat ?? (v.driver ? v.freeSeat?.(1) ?? 1 : 0); if (s >= 0 && v.enter(this, s)) return true;
    if (v.def?.bed && !v.bedRider) return this.rideBed(v); return false;
  }
  onEnterVehicle(v, seat) { this.vehicle = v; this.seat = seat; this.stop(); this.mode = 'vehicle'; if (this.held) this.held.visible = false; }
  onExitVehicle(v, { force, pos }) { this.vehicle = null; this.seat = -1; this.mode = 'walk'; this.clip = null; if (this.held) this.held.visible = true; const p = this.actor.pos; p.copy(pos); this.gy = p.y; this.prev.copy(p); this.cur.copy(p); this.prevH = this.actor.heading; if (force) this.jacked = this.sys.time; this.sys.onNpcExit?.(this, v, force); }
  rideBed(v) { v.bedRider = this; this.vehicle = v; this.actor.inVehicle = v; this.mode = 'bed'; const r = this.character.root, b = v.def.bed; (v.tilt || v.object).add(r); r.position.set(0, b.y + 0.02, (b.z0 + b.z1) / 2); r.rotation.set(0, 0, 0); this.character.play?.('sit', { fade: 0.2 }); this._bedY = null; return true; }
  leaveVehicle() {
    const v = this.vehicle; if (!v) return; if (this.mode === 'bed') { v.bedRider = null; this.vehicle = null; this.actor.inVehicle = null; this.mode = 'walk'; this.clip = null; _a.set(0, 0, -(v.def.dims[2] / 2 + 0.7)).applyQuaternion(v.object.quaternion).add(v.object.position); this.game.scene.add(this.character.root); this.actor.pos.copy(_a); this.teleport(_a.x, _a.z, v.heading); return; } v.exit(this);
  }

  // ---- 被弾
  takeHit(h) {
    const a = this.actor; if (a.down && this.mode === 'ragdoll') { if (this.ko || this.gone) return false; const d = (h.dmg || 0) * (this.ally && h.from?.kind === 'player' ? 0.15 : 0.5); if (d <= 0) return false; a.hp = Math.max(0, a.hp - d); this.mem.lastHit = h.from; this.mem.hitT = this.sys.time; if (this.ragT < 1.5) this.downT = Math.max(this.downT, 1); this.game.events.emit('actor:hit', { actor: a, hit: h }); this.sys.onHit?.(this, h); if (a.hp <= 0) { this.ko = true; this.downT = (this.trait.strong ? 10 : 16) + this.rng.range(0, 6); this.starT = 0; this.game.events.emit('actor:down', { actor: a, by: h.from || null, weapon: h.weapon }); this.game.fx?.stars?.(a, this.downT); } return true; } if (this.gone || this.vehicle && h.type !== 'fall') return false; const st = this.trait.strong, from = h.from; let d = h.dmg || 0; if (this.ally && from?.kind === 'player') d *= 0.15; if (st) d *= 0.7; if (this.arch === 'riot' && h.type !== 'blast' && h.dir && this.heldId === 'shield') { const f = Math.sin(a.heading) * h.dir.x + Math.cos(a.heading) * h.dir.z; if (f < -0.35) { d *= 0.25; h = { ...h, ragdoll: h.force > 12, force: h.force * 0.4 }; this.game.audio?.play?.('metal_hit', { pos: a.pos }); } }
    a.hp = Math.max(0, a.hp - d); this.mem.lastHit = from; this.mem.hitT = this.sys.time; this.game.events.emit('actor:hit', { actor: a, hit: h }); if (h.stun) this.stunT = Math.max(this.stunT, h.stun);
    const f = h.force || 0, lim = st ? 9.5 : 6.5, phoning = this.report.active; if (phoning && d > 0) { this.report.stop(); this.hold(this.weapon); }
    if (a.hp <= 0 || (h.ragdoll && !(st && f < 8)) || (f > lim && !h.soft)) { this.knock(h, a.hp <= 0); }
    else if (h.soft) { this.pushed((h.dir?.x || 0) * 0.5, (h.dir?.z || 0) * 0.5, true); }
    else { this.character.oneShot?.('hit', { upper: st > 0 }); this.busyT = st ? 0.12 : 0.38; this.pushV.x += (h.dir?.x || 0) * Math.min(3.2, f * 0.6); this.pushV.z += (h.dir?.z || 0) * Math.min(3.2, f * 0.6); }
    if (phoning) this.say(this.sys.lines.pick('phoneStopped'), 0, { force: true }); else if (a.hp > 0 && this.rng.chance(0.6)) this.say(this.ally ? this.sys.lines.from(this.sys.data.kiyo.lines.hurt) : this.police ? this.sys.lines.police('hit') : this.sys.lines.pick('hurt'));
    if (this.mode !== 'ragdoll') this._retaliate(from, h); this.sys.onHit?.(this, h); return true;
  }
  _retaliate(from, h) {
    if (!from || this.police || this.ally || this.mission && this.behavior === 'attack' || this.behavior === 'script') return; if (this.behavior === 'attack') { if (from !== this.target && from.kind !== 'player') this.target = from; return; }
    const br = this.trait.brave + (this.trait.strong ? 0.35 : 0); if (this.rng.next() < br) { this.react('attack', 26, { target: from }); this.say(this.villager?.lines?.fight && this.rng.chance(0.7) ? this.sys.lines.from(this.villager.lines.fight) : this.sys.lines.pick('fight'), 0, { force: true }); } else { this.react(this.rng.chance(0.2) ? 'cower' : 'flee', 12, { from }); void h; }
  }
  knock(h, ko) {
    if (this.vehicle) this.leaveVehicle(); const a = this.actor, ch = this.character; this.stop(); this.mode = 'ragdoll'; a.down = true; this.ko = ko; this.downT = ko ? (this.trait.strong ? 10 : 16) + this.rng.range(0, 6) : 1.5 + this.rng.next(); this.ragT = 0; const d = _a.copy(h.dir || UP).normalize().multiplyScalar(Math.max(2.5, h.force || 3)); if (d.y < 1) d.y = 1 + (h.force || 0) * 0.08;
    ch.root.position.copy(a.pos); ch.root.rotation.set(0, a.heading, 0); ch.root.updateMatrixWorld(true); if (this.held) this.held.visible = false; ch.setRagdoll?.(true, { impulse: d.clone().multiplyScalar(52), velocity: d.clone() }); ch.setExpression?.('surprise', 1); a.vel.copy(d);
    if (ko) { this.game.events.emit('actor:down', { actor: a, by: h.from || null, weapon: h.weapon }); this.game.fx?.stars?.(a, this.downT); this.starT = 0; }
  }
  _ragdoll(dt) {
    const a = this.actor, ch = this.character; this.ragT += dt; const rp = ch.ragdollPos; if (rp && ch.setRagdoll) { _a.copy(rp); if (Number.isFinite(_a.x)) { a.vel.copy(_a).sub(a.pos).multiplyScalar(1 / Math.max(dt, 1e-3)).clampLength(0, 25); a.pos.copy(_a); const gy = heightAt(this.game, a.pos.x, a.pos.z); if (a.pos.y < gy - 2) a.pos.y = gy; } }
    this.prev.copy(a.pos); this.cur.copy(a.pos); if (a.vel.lengthSq() < 0.5 || this.ragT > 4) this.downT -= dt; if (this.ko && !this.game.fx?.stars && (this.starT -= dt) < 0) { this.starT = 0.5; _b.copy(a.pos).y += 0.55; this.game.fx?.burst?.('star', _b, { scale: 0.35 }); }
    if (this.downT <= 0) this.wake();
  }
  wake() {
    const a = this.actor, ch = this.character, ko = this.ko; ch.setRagdoll?.(false); ch.setExpression?.('surprise', 0); a.pos.y = floorAt(this.game, a.pos.x, a.pos.y + 0.4, a.pos.z, 0.8, 5); const s = this.sys.grid?.snap(a.pos.x, a.pos.z, 4); if (s && Math.hypot(s.x - a.pos.x, s.z - a.pos.z) > 1.2) { a.pos.x = s.x; a.pos.z = s.z; } this.gy = a.pos.y; this.prev.copy(a.pos); this.cur.copy(a.pos); a.down = false; a.vel.set(0, 0, 0); this.mode = 'walk'; this.ko = false; this.busyT = clamp((ch.oneShot?.('getup', { fade: 0.25 }) || 1.2) * 0.95, 0.5, 2.6); this.clip = null; if (this.held) this.held.visible = true;
    if (ko) { a.hp = a.maxHp * 0.6; this.koCount = (this.koCount || 0) + 1; this.say(this.ally ? this.sys.lines.from(this.sys.data.kiyo.lines.up) : this.police ? this.sys.lines.police('hit') : this.sys.lines.pick('getup'), 0, { force: true }); if (this.mission) return; if (!this.police && !this.ally) { const tg = this.mem.lastHit; if (this.trait.strong && this.koCount < 3 && tg && this.rng.chance(0.55)) this.react('attack', 24, { target: tg }); else this.react('flee', 10, { from: tg, slow: true }); } } else if (!this.mission && this.mem.lastHit && !this.police) this._retaliate(this.mem.lastHit, {});
  }
  pushed(dx, dz, hard = false) { this.pushV.x += dx * (hard ? 3 : 6); this.pushV.z += dz * (hard ? 3 : 6); this.sys.onBump?.(this, hard); }

  // ---- 毎tick
  update(dt) {
    this.t += dt; this.bt += dt; if (this.sayT > 0 && (this.sayT -= dt) <= 0) this.character.setTalking?.(false); if (this.busyT > 0) this.busyT -= dt; if (this.stunT > 0) this.stunT -= dt; if (this.atkT > 0) this.atkT -= dt;
    const a = this.actor; if (this.mode === 'ragdoll') { this._ragdoll(dt); this._anim(dt); return; }
    if (this.mode === 'vehicle') { this._anim(dt); return; }
    if (this.mode === 'bed') { const v = this.vehicle; if (!v || v.dead || v.wreck) { this.leaveVehicle(); return; } const b = v.def.bed; a.pos.set(0, b.y, (b.z0 + b.z1) / 2).applyQuaternion(v.object.quaternion).add(v.object.position); a.vel.copy(v.actor.vel); a.heading = v.heading; this._anim(dt); return; }
    if (this.reactT > 0 && (this.reactT -= dt) <= 0) this.calm();
    if ((this.thinkT -= dt) <= 0) { const far = this.d2 > 3600; this.thinkT += far ? 0.5 : 0.2; this.think(far ? 0.5 : 0.2); if (this.gone || this.mode !== 'walk') return; }
    if (this.report.active) this._reportTick(dt);
    this._swing(dt); this.move(dt); this._anim(dt);
  }
  _reportTick(dt) { const r = this.report; if (r.tick(dt)) { this.hold(this.weapon); this.sys.onReported?.(this, r); } }
  move(dt) {
    const a = this.actor, p = a.pos, G = this.sys.grid; this.prev.copy(this.cur); this.prevH = a.heading; let vx = 0, vz = 0, tgt = 0; const stop = this.busyT > 0 || this.stunT > 0;
    if (!stop && this.pi < this.path.length) {
      let q = this.path[this.pi], dx = q[0] - p.x, dz = q[1] - p.z, d = Math.hypot(dx, dz); const last = this.pi === this.path.length - 1;
      if (d < (last ? this.arriveR || 0.35 : 0.9)) { this.pi++; if (last) { const f = this.onArrive; this.onArrive = null; this.want = 0; f?.(true); } }
      else { const sp = this.want * (last && d < 1.5 && !this.run ? 0.5 + d / 3 : 1); vx = dx / d; vz = dz / d; this._avoid(vx, vz); vx += this.ax; vz += this.az; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l; const h = Math.atan2(vx, vz), dh = Math.abs(wrapAngle(h - a.heading)); tgt = sp * clamp(1.3 - dh * 0.5, 0.25, 1); a.heading = turn(a.heading, h, dt * (this.run ? 9 : 5)); }
    } else if (this.faceT && !stop) { const f = this.faceT.pos || this.faceT, h = headingTo(p.x, p.z, f.x, f.z); if (Math.abs(wrapAngle(h - a.heading)) > 0.15) a.heading = turn(a.heading, h, dt * 4.5); }
    else if (this.faceH != null && !stop) a.heading = turn(a.heading, this.faceH, dt * 4);
    this.speed = damp(this.speed, tgt, tgt > this.speed ? 5 : 9, dt); let mx = Math.sin(a.heading) * this.speed, mz = Math.cos(a.heading) * this.speed; if (tgt > 0) { const k = 0.65; mx = mx * (1 - k) + vx * this.speed * k; mz = mz * (1 - k) + vz * this.speed * k; }
    if (this.pushV.lengthSq() > 1e-4) { mx += this.pushV.x; mz += this.pushV.z; this.pushV.multiplyScalar(Math.exp(-8 * dt)); }
    if (mx * mx + mz * mz > 1e-5) {
      let nx = p.x + mx * dt, nz = p.z + mz * dt; if (G && !this.noGrid) { const here = G.free(p.x, p.z); if (here && !G.free(nx, nz)) { if (G.free(nx, p.z)) nz = p.z; else if (G.free(p.x, nz)) nx = p.x; else { nx = p.x; nz = p.z; } } }
      const moved = Math.hypot(nx - p.x, nz - p.z); if (tgt > 0.3 && moved < tgt * dt * 0.25) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 0.6); p.x = nx; p.z = nz; this.moved = true;
    } else if (tgt > 0.3) this.stuck += dt;
    if (this.stuck > 1.6) this._unstick();
    // 床の高さ
    if (this.moved && ((this.game.time.frame + this.uid) & 3) === 0) { this.moved = false; const fy = this.d2 < 3000 ? floorAt(this.game, p.x, this.gy, p.z, 0.9, 5) : heightAt(this.game, p.x, p.z); if (this.d2 >= 3000 || fy < this.gy + 0.6) this.gy = fy; /* 当たりの中から測ると始点がそのまま返り、壁を登ってしまう。1段で0.6mを超える上りは床と見なさない */ if (this.gy < heightAt(this.game, p.x, p.z) - 0.4) this.gy = heightAt(this.game, p.x, p.z); }
    p.y += (this.gy - p.y) * (1 - Math.exp(-14 * dt)); a.vel.set((p.x - this.cur.x) / dt, 0, (p.z - this.cur.z) / dt); this.cur.copy(p);
  }
  _unstick() {
    this.stuck = 0; this.sys.stats.unstick++; const g = this.goal, n = (this.nStuck = (this.nStuck || 0) + 1), p = this.actor.pos; if (!g) { this.stop(); return; }
    if (n % 3 === 0) { if (!this.sys.inView(p) || this.d2 > 3600) { const s = this.sys.grid?.snap(p.x, p.z, 10); const q = this.path[Math.min(this.pi + 1, this.path.length - 1)] || (s && [s.x, s.z]); if (q) { p.x = q[0]; p.z = q[1]; this.gy = heightAt(this.game, p.x, p.z); return; } } const f = this.onArrive; this.stop(); f?.(false); return; }
    this.sys.requestPath(this, g.x, g.z); const s = this.rng.sym(2.2); this.pushV.x += Math.cos(this.actor.heading) * s; this.pushV.z -= Math.sin(this.actor.heading) * s;
  }
  /** 人と車をよける */
  _avoid(dx, dz) {
    if (((this.game.time.frame + this.uid) & 1) && this.ax != null) return; this.ax = 0; this.az = 0; const p = this.actor.pos, L = this.game.actors?.query(p.x, p.z, 2.4, null, _q); if (!L) return;
    for (let i = 0; i < L.length; i++) {
      const o = L[i]; if (o === this.actor || o.inVehicle || o === this.target || o.kind === 'prop') continue; let ex = p.x - o.pos.x, ez = p.z - o.pos.z, d = Math.hypot(ex, ez) || 0.01; const veh = o.kind === 'vehicle';
      if (veh && o.owner?.def) { const v = o.owner, h = v.heading, c = Math.cos(h), s = Math.sin(h), lx = ex * c - ez * s, lz = ex * s + ez * c, hw = v.def.dims[0] / 2 + 0.45, hl = v.def.dims[2] / 2 + 0.45, ox = Math.abs(lx) - hw, oz = Math.abs(lz) - hl; const D = Math.max(ox, oz); if (D > 0.8) continue; const w = (0.8 - D) * 1.6, sx = Math.sign(lx) || 1, sz = Math.sign(lz) || 1; let nx, nz; if (ox > oz) { nx = c * sx; nz = -s * sx; } else { nx = s * sz; nz = c * sz; } if (D < 0) { this.pushV.x += nx * 0.5; this.pushV.z += nz * 0.5; } this.ax += nx * w; this.az += nz * w; const tx = -nz, tz = nx, sg = Math.sign(tx * dx + tz * dz) || 1; this.ax += tx * sg * w * 0.8; this.az += tz * sg * w * 0.8; continue; }
      const m = 0.62 + o.radius; if (d > m + 0.5) continue; ex /= d; ez /= d; const ahead = -(ex * dx + ez * dz); if (d < 0.5) { this.pushV.x += ex * 0.35; this.pushV.z += ez * 0.35; } if (ahead < -0.2) continue; const w = (m + 0.5 - d) * 0.9; const sd = ex * dz - ez * dx > 0 ? 1 : -1; this.ax += ex * w * 0.6 + dz * sd * w * 0.7; this.az += ez * w * 0.6 - dx * sd * w * 0.7;
    }
  }
  _anim(dt) {
    const ch = this.character, a = this.actor; if (this.mode === 'walk' && !this.report.active) {
      const mv = this.speed > 0.12; if (mv) { if (this.clip !== '~loco') { this.clip = '~loco'; } LOCO.speed = this.speed; LOCO.strafe = 0; LOCO.turn = 0; LOCO.crouch = false; ch.setLocomotion?.(LOCO); } else { const c = this.stunT > 0 ? 'stunned' : this.poseClip || 'idle'; if (this.clip !== c) { this.clip = c; ch.play?.(c, { fade: 0.25, loop: true, speed: this.poseSpeed || 1 }); } }
    } else if (this.report.active && this.speed < 0.2 && this.clip !== 'phone') { this.clip = 'phone'; ch.play?.('phone', { fade: 0.2 }); }
    // LOD: 遠い・画面外は更新を間引く
    const d2 = this.d2 ?? 0, vis = this.vis !== false, step = d2 < 625 && vis ? 1 : d2 < 2500 && vis ? 2 : vis ? 4 : 8; this.animAcc += dt; const lod = d2 < (this.sys.game?.settings.quality === 'low' ? 100 : 400) ? 0 : d2 < 2500 ? 1 : 2; if (lod !== this.lod) { this.lod = lod; ch.setLOD?.(lod); }
    if (this.mode === 'ragdoll' || (this.game.time.frame + this.uid) % step === 0) { ch.update?.(this.animAcc); this.animAcc = 0; if (this.mode === 'bed') this._bedFit(); }
    void a;
  }
  _bedFit() { const r = this.character.root, h = this.character.bone?.('hips'); if (!h) return; h.getWorldPosition(_a); r.worldToLocal(_a); const b = this.vehicle.def.bed; r.position.y = b.y + 0.1 - _a.y; r.position.z = b.z1 - 0.45 - _a.z; r.rotation.y = Math.PI; r.position.z = b.z1 - 0.45 + _a.z; }
  frame(al) { if (this.mode !== 'walk') return; const r = this.character.root; r.position.lerpVectors(this.prev, this.cur, al); r.rotation.set(0, this.prevH + wrapAngle(this.actor.heading - this.prevH) * al, 0); if (this.heldId === 'shield' && this.held?.parent && this.held.visible && this.d2 < 6400) { r.updateWorldMatrix(true, false); this.held.parent.updateWorldMatrix(true, false); this.held.parent.matrixWorld.decompose(_a, _sq, _b); this.held.quaternion.copy(_sq.invert()).multiply(_sr.setFromAxisAngle(UP, r.rotation.y)); } }   // 盾は手の向きによらず正面に立てる

  // ---- 判断
  think(dt) {
    const pl = this.game.player?.actor, p = this.actor.pos; this.poseClip = 'idle'; this.poseSpeed = 1;
    const look = pl && this.d2 < 90 && !(this.behavior === 'flee') ? pl : null; if (look !== this._lk) { this._lk = look; } if (look) { _a.copy(look.pos).y += (look.height || 1.5) * 0.9; this.character.lookAt?.(_a); } else this.character.lookAt?.(null);
    if (this.stunT > 0) { this.stop(); return; } const f = BEH[this.behavior]; if (f) f(this, dt, pl); else this.doAct(this.behavior, dt, this.bo); void p;
  }
  /** その場の仕草を続ける。o: {x,z,heading,r} */
  doAct(act, dt, o = {}) {
    const A = ACTS[act] || ACTS.idle, p = this.actor.pos; if (A.wander) return BEH.wander(this, dt); const hx = o.x ?? this.home.x, hz = o.z ?? this.home.z, R = A.roam || 0;
    if (this.path.length && this.pi < this.path.length || this.wait) return; if (Math.hypot(hx - p.x, hz - p.z) > Math.max(2.2, R + 2) && !o.fixed) { this.goTo(hx, hz, { onArrive: NOP }); return; }
    if (A.held && this.heldId !== A.held && !this.weapon) this.hold(A.held); this.poseClip = A.loop; this.poseSpeed = A.speed || 1; this.actT -= dt; if (o.heading != null && !this.faceT) this.faceH = o.heading;
    if (A.pair) { this._chat(dt); return; }
    if (this.actT <= 0) { this.actT = (A.every?.[1] || 9) * this.rng.range(0.6, 1.5); if (A.every) { this.busyT = Math.min(3, this.character.oneShot?.(A.every[0], {}) || 0.6); } if (R && this.rng.chance(0.55)) { const an = this.rng.next() * TAU, r = this.rng.next() * R; const x = hx + Math.sin(an) * r, z = hz + Math.cos(an) * r; if (this.sys.grid?.free(x, z)) this.goTo(x, z, { onArrive: NOP }); } if (A.talk && this.rng.chance(0.3)) this.say(this.sys.lines.pick(A.talk), 0, { far: 11 }); }
  }
  /** 立ち話。相手と向き合い、身ぶりを交代で。掛け合い(duets)は近くにいる時だけ聞こえる */
  _chat(dt) {
    const S = this.sys, n = S.nearNpc(this, 3.4); this.poseClip = 'idle'; if (this.d2 < 1200 && this.game.wanted?.level >= 2) { this.duet = null; this.talkT = 0; this.faceT = this.game.player.actor; if (this.sayT <= 0 && this.d2 < 380 && this.rng.chance(0.02)) this.say(S.lines.pick('wantedSeen')); return; } if (!n) { this.faceT = null; this.duet = null; this.talkT = 0; return; } this.faceT = n.actor; if (this.talkT > 0) { this.talkT -= dt; this.poseClip = this.talkClip; }
    const D = this.duet; if (D) { if ((D.t -= dt) > 0) return; const l = D.L[D.i], who = D.i & 1 ? D.o : this; if (l == null || D.o.gone || D.o.actor.down || D.o.behavior !== 'gossip' && !D.o.soul) { this.duet = null; this.actT = this.rng.range(7, 15); return; } D.i++; const sec = clamp(1.4 + l.length * 0.09, 1.8, 6); D.t = sec + 0.5; who.say(l, sec, { force: true, far: 21 }); who.talkT = sec; who.talkClip = this.rng.chance(0.5) ? 'talk' : 'talk2'; return; }
    if (this.actT > 0) { this.actT -= dt; return; } if (this.talkT > 0 || n.talkT > 0 || n.duet || this.sayT > 0 || n.sayT > 0) return;
    if (this.d2 < 380 && S.data.duets?.length && this.rng.chance(0.6)) { const L = S.lines.duet(S.data.duets); if (L) { this.duet = { L, i: 0, o: n, t: 0 }; return; } }
    this.actT = this.rng.range(3, 8); this.talkT = this.rng.range(2.5, 5); this.talkClip = this.rng.chance(0.5) ? 'talk' : 'talk2'; if (this.d2 < 225 && this.rng.chance(0.7)) { this.say(this.villager?.lines?.gossip && this.rng.chance(0.4) ? S.lines.from(this.villager.lines.gossip) : S.lines.pick(this.rng.chance(0.25) ? 'gossipUme' : 'gossip'), 0, { far: 15 }); this.talkT = Math.max(this.talkT, this.sayT); }
  }
  startReport(sev, x, z) { if (this.report.active || this.down || this.vehicle) return false; this.stop(); this.faceT = null; this.hold('phone'); this.report.start(sev, x, z, 0.8 + this.trait.phone * 0.4); this.clip = null; this.say(this.sys.lines.pick('phone'), 0, { force: true, far: 30 }); this.behavior0 = this.behavior; return true; }
  // ---- 攻撃
  tryAttack(t) {
    const w = this.weaponDef, p = this.actor.pos, d = Math.hypot(t.pos.x - p.x, t.pos.z - p.z) - (t.kind === 'vehicle' ? t.radius * 0.7 : t.radius || 0.3); if (d > w.range || this.atkT > 0 || this.busyT > 0 || Math.abs(t.pos.y - p.y) > 1.8) return false;
    this.stop(); this.faceT = t; this.actor.heading = headingTo(p.x, p.z, t.pos.x, t.pos.z); const c = this.weapon ? w.clip : this.rng.chance(0.5) ? 'punch1' : this.rng.chance(0.7) ? 'punch2' : 'kick'; this.character.oneShot?.(c, { fade: 0.08 }); this.swing = { t: w.at + (this.ally ? 0 : 0.12), w, target: t }; this.atkT = w.cool * this.rng.range(0.85, 1.35) / (this.trait.strong ? 1.15 : 1); this.busyT = w.at + 0.25; return true;
  }
  _swing(dt) {
    const s = this.swing; if (!s) return; if ((s.t -= dt) > 0) return; this.swing = null; const t = s.target, p = this.actor.pos; if (t.down || !t.alive) return; const dx = t.pos.x - p.x, dz = t.pos.z - p.z, d = Math.hypot(dx, dz) || 1; if (d - (t.radius || 0.3) > s.w.range + 0.35) return;
    const k = this.trait.power || 1; t.takeHit?.({ dmg: s.w.dmg * (0.7 + 0.45 * k), dir: new V(dx / d, 0.18, dz / d), force: s.w.force * (0.7 + 0.4 * k), from: this.actor, weapon: this.weapon || 'fist', type: 'blunt', ragdoll: s.w.force * k > 13 }); _b.copy(t.pos).y += 1; this.game.fx?.burst?.('impact', _b, { scale: 0.6 }); this.game.audio?.play?.('hit_light', { pos: t.pos });
  }
  dispose() { this.gone = true; if (this.vehicle) { if (this.mode === 'bed') this.leaveVehicle(); else this.vehicle.exit(this, { silent: true }); } this.hold(null); this.character.setTalking?.(false); this.character.setRagdoll?.(false); this.game.actors?.remove(this.actor); this.actor.alive = false; this.sys.release(this); }
}
const ME = { okami: 'わたし', musume: 'わたし', baba: 'わたし', wakamono: '俺', oyaji: '俺', worker: '俺' };   // 一人称
const LOCO = { speed: 0, strafe: 0, turn: 0, crouch: false }, UP = new V(0, 1, 0), NOP = () => {};
const turn = (a, b, m) => { const d = wrapAngle(b - a); return wrapAngle(a + clamp(d, -m, m)); };

/** 行動の表。(n, dt, playerActor) */
export const BEH = {
  idle(n, dt) { n.doAct(n.bo?.act || 'stand', dt, { fixed: true, heading: n.bo?.heading }); },
  script() {},
  wander(n, dt) {
    if (n.wait || n.pi < n.path.length) return; n.faceT = null; if (n.pauseT > 0) { n.pauseT -= dt; return; }
    if (n.rng.chance(0.3)) { n.pauseT = n.rng.range(2, 7); return; } const q = n.sys.strollTarget(n); if (q) n.goTo(q.x, q.z, { onArrive: NOP }); else n.pauseT = 3;
  },
  routine(n, dt) { n.sys.routineTick(n, dt); },
  flee(n, dt, pl) {
    const f = n.bo.from?.pos ? n.bo.from : pl; if (!f) return n.calm(); const p = n.actor.pos, d = Math.hypot(p.x - f.pos.x, p.z - f.pos.z); if (d > 48) { n.stop(); n.poseClip = 'idle'; if (n.saved && n.reactT <= 0) n.calm(); return; } if (n.pi < n.path.length && n.bt < 3.5) return; n.bt = 0; n.run = !n.bo.slow;
    const h = headingTo(f.pos.x, f.pos.z, p.x, p.z); let bx = null, bz = 0, bs = -1; for (let i = 0; i < 7; i++) { const a = h + (i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.45), L = 13 + (i % 3) * 4, x = p.x + Math.sin(a) * L, z = p.z + Math.cos(a) * L, c = n.sys.grid?.cell(x, z) ?? 10; if (!c) continue; const s = (n.sys.grid?.clear(p.x, p.z, x, z, 60) ? 10 : 4) - i * 0.8 - c * 0.05; if (s > bs) { bs = s; bx = x; bz = z; } }
    if (bx == null) { n.setBehavior('cower', n.bo); return; } n.goTo(bx, bz, { run: !n.bo.slow, onArrive: NOP }); if (n.rng.chance(0.35)) n.say(n.sys.lines.pick('flee'));
  },
  cower(n) { n.stop(); n.poseClip = 'cower'; if (n.rng.chance(0.03)) n.say(n.sys.lines.pick('cower')); },
  handsup(n, dt, pl) { n.stop(); n.poseClip = 'handsup'; n.faceT = pl; },
  stare(n, dt, pl) { n.stop(); n.faceT = pl; n.poseClip = 'idle'; },
  attack(n, dt) {
    const t = n.target; if (!t || t.alive === false || t.down || t.hidden) { if (t?.down && !n.ally && !n._won) { n._won = true; n.say(n.villager?.lines?.win && n.rng.chance(0.6) ? n.sys.lines.from(n.villager.lines.win) : n.police ? n.sys.lines.police('l2') : n.sys.lines.pick('win'), 0, { force: true }); n.character.oneShot?.('bow', {}); n.busyT = 1.2; } n.stop(); if (!n.mission && n.bt > 3) n.calm(); n.poseClip = 'idle'; return; }
    n._won = false; const veh = t.inVehicle, tp = t.pos, p = n.actor.pos, d = Math.hypot(tp.x - p.x, tp.z - p.z); if (d > (n.mission ? 90 : 45)) { if (!n.mission) n.calm(); else n.goTo(tp.x, tp.z, { run: true, onArrive: NOP }); return; }
    n.faceT = t; if (veh && Math.abs(veh.speed) < 3 && d < 3.2 && t.kind === 'player') { if (n.atkT <= 0 && (n.trait.strong || veh.def.style !== 'car')) { n.atkT = 2.5; n.character.oneShot?.('swing', {}); veh.exit(t.owner || t, { force: true }); } else if (n.atkT <= 0) { n.atkT = 1.4; n.character.oneShot?.('kick', {}); veh.takeHit?.({ dmg: 8, dir: new V(Math.sin(n.heading), 0.1, Math.cos(n.heading)), force: 2, from: n.actor, weapon: 'fist', type: 'blunt' }); } return; }
    if (n.tryAttack(veh ? veh.actor : t)) return; if (d > n.weaponDef.range * 0.85 && n.busyT <= 0) { const cl = n.sys.grid?.clear(p.x, p.z, tp.x, tp.z, 200) ?? true; if (cl) n.goTo(tp.x, tp.z, { run: d > 3, direct: true, onArrive: NOP }); else if (!n.wait && (n.pi >= n.path.length || n.bt > 1.2)) { n.bt = 0; n.goTo(tp.x, tp.z, { run: true, onArrive: NOP }); } }
  },
  guard(n, dt, pl) {
    const r = n.bo.radius || 9; n.poseClip = 'idle'; const h = n.bo.x != null ? n.bo : n.home; if (pl && !pl.down && n.d2 < (r + 6) ** 2) { n.faceT = pl; const dx = pl.pos.x - h.x, dz = pl.pos.z - h.z; if (dx * dx + dz * dz < r * r && !n.warned) { n.warned = n.t; n.say(n.bo.warn || (n.police ? n.sys.lines.police('l1') : 'おい。そこから先は関係者だけだ。'), 0, { force: true }); } if (n.warned && dx * dx + dz * dz < (r * 0.65) ** 2 && n.t - n.warned > 2.5) { n.saved = { b: 'guard', o: n.bo }; const s = n.saved; n.setBehavior('attack', { target: pl }); n.saved = s; n.reactT = 40; n.say(n.sys.lines.pick('fight')); } } else { n.warned = 0; n.faceT = null; if (Math.hypot(h.x - n.pos.x, h.z - n.pos.z) > 1.5 && n.pi >= n.path.length && !n.wait) n.goTo(h.x, h.z, { onArrive: NOP }); else if (h.heading != null) n.faceH = h.heading; }
  },
  follow(n, dt, pl) {
    const t = n.bo.target || pl; if (!t) return; if (t.alive === false && n.ambient) { n.base = { b: 'wander', o: {} }; n.setBehavior('wander'); return; } const p = n.actor.pos, d = Math.hypot(t.pos.x - p.x, t.pos.z - p.z), R = n.bo.dist || 2.4; n.poseClip = 'idle'; if (d < R + 0.4) { if (n.pi < n.path.length) n.stop(); n.faceT = d < R ? t : null; return; }
    if (n.pi < n.path.length && n.bt < 0.5) return; if (n.wait) return; n.bt = 0; const ts = Math.hypot(t.vel?.x || 0, t.vel?.z || 0), h = t.heading || 0, off = n.bo.side ?? 1.1, tx = t.pos.x + Math.cos(h) * off - Math.sin(h) * 1.2, tz = t.pos.z - Math.sin(h) * off - Math.cos(h) * 1.2; n.runSpeedNow = d > 14 ? 9.5 : d > 5 ? Math.max(5.5, ts + 1) : Math.max(1.6, ts); n.goTo(tx, tz, { run: d > 4.5, onArrive: NOP }); n.want = n.ally || n.bo.fast ? n.runSpeedNow : Math.min(n.runSpeed, n.runSpeedNow);
  },
};
