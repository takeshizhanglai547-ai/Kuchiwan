// src/enemies/turret.js — RELAY GENERATOR with a defense gun (stage-2 objective).
// Static. Registers a static box collider for its base (tagged with the actor, so
// projectiles that hit the base damage the generator). Owner: enemy AI designer.
//
// Behaviour:
//   * aimed bursts (turret_gun) — telegraphed: red laser sight sweeping onto the target +
//     muzzle glint + chirp before the first round;
//   * SUPPRESSIVE FIRE (relay_suppressor) — a long, wide burst that walks ACROSS the target's
//     predicted path (area denial: it forces the player to move rather than to be hit);
//   * REINFORCEMENTS — once engaged (or hurt) the relay launches a pair of GNAT drones out of
//     its mast (HUD warning + launch tube blast), at most `calls` times, with a global drone cap;
//   * BARRIER (act 2, east) — `linkTo(walker)`: while that walker lives the relay takes LINK.mul of the
//     damage; a cyan beam runs from the walker to the core. It burns out by itself after LINK.max s
//     under fire, so a walker nobody can reach never blocks the mission.
import * as THREE from 'three';
import { Enemy } from './enemy.js';
import { node, makeAnimator } from './models.js';
import { Loadout } from '../weapons/weapons.js';
import { playTell, wrapAngle } from './ai.js';

export const TURRET_STATS = {
  ap: 1500, acs: { max: 1200, staggerTime: 2.0, decayRate: 0.25 },
  radius: 5.8, height: 13, aimHeight: 9.2, fireRange: 280, accuracy: 0.7,
};

export const RELAY_AI = {
  wakeRange: 300, headRate: 1.6,
  aimed: {
    slot: 'R', group: 'turret', aimTime: 0.55, glintAt: 0.15, errStart: 6, errEnd: 1.3, errTau: 0.18,
    sight: true, sightColor: [7.5, 0.6, 0.3], sightWidth: 0.08, sightPx: 1.3, glintFx: 'iw_glint', glintScale: 1.3,
    tell: 'relay', retry: 0.4, holdSight: 0.12, range: 290, facing: 0.1,
  },
  suppress: {
    slot: 'S', group: 'turret', aimTime: 0.5, glintAt: 0.15, errStart: 3, errEnd: 0, errTau: 0.2,
    sight: true, sightColor: [7.5, 0.6, 0.3], sightWidth: 0.08, sightPx: 1.3, glintFx: 'iw_glint', glintScale: 1.6,
    tell: 'relay', retry: 0.4, holdSight: 0.1, range: 330, facing: 0.2,
    width: 34, ahead: 0.6,                      // m swept across the path; lead seconds of the sweep centre
  },
  suppressEvery: [7, 11],
  reinforce: { range: 230, delay: [9, 14], hurt: 0.7, every: 24, calls: 2, count: 2, cap: 7, up: 24 },
};

/** Grid shroud: a relay shrugs off fire from far away or from high above; it has to be fought where its
 *  defenders are. dist = m, high = m above its foot. */
export const SHROUD = { mul: 0.3, dist: 135, high: 34, sayEvery: 12 };
/** Barrier fed by a guard walker. */
export const LINK = { mul: 0.12, max: 60, color: [0.9, 4.2, 6.5], width: 0.16, px: 2.2 };

const _c = new THREE.Vector3(), _h = new THREE.Vector3(5, 4, 5), _d = new THREE.Vector3(), _p = new THREE.Vector3();

/** Relay news waits its turn between the mission's own callouts. */
const _say = (g) => (g.mission && g.mission.say) || ((a, b, c, d) => g.hud.callout(a, b, c, d));

export class Turret extends Enemy {
  constructor(game, template) {
    const S = TURRET_STATS;
    super(game, { type: 'turret', name: 'RELAY GENERATOR', ap: S.ap, acs: S.acs, radius: S.radius, height: S.height, aimHeight: S.aimHeight, accuracy: S.accuracy, corpseTime: Infinity, trackTau: 0.22, leadFactor: 0.9 });
    this.fcCfg = RELAY_AI.aimed;
    this.model = template.clone();
    this.root.add(this.model);
    this.head = node(this.model, 'head');
    this.barrel = node(this.model, 'barrel');
    this.core = node(this.model, 'core');
    this.muzzles.R = node(this.model, 'muzzle');
    this.muzzles.S = this.muzzles.R;
    this.loadout = new Loadout(game, this, { R: 'turret_gun', S: 'relay_suppressor' });
    this._trig = { R: false, S: false };
    this.collider = null;
    this.mode = 'aimed';
    this.suppressT = 0; this.callT = 0; this.calls = 0; this.engagedT = 0;
    this.sweepSide = 1;
    this.link = null; this.linkT = 0; this.linkSaid = false; this.waits = false; this.shroudT = 0; this.beam = -1; this.deflectT = 0;
    this.kickP = 0; this.kickR = 0; this.kickVP = 0; this.kickVR = 0;
    this.headRest = this.head.rotation.clone();          // kick / droop are offsets from the authored pose
    this.anim = makeAnimator('turret', this.model, this);
    this.setupHitVolumes(this.model, ['base', 'core', 'head', 'barrel'], template);
    this.setupOutline(this.model, template);
  }

  /** Hit reaction: the gun head rocks on its mount (spring); heavy hits arc off the core. */
  onHit(hit, res) {
    super.onHit(hit, res);
    if (this.linkUp) this._deflect(hit);
    if (!this.alive || !(res && res.damage > 0)) return;
    const imp = hit.impact * (hit.splashFrac === undefined ? 1 : hit.splashFrac);
    const amt = Math.min(0.12, 0.01 + imp / 3000);
    if (hit.dir) _d.copy(hit.dir); else if (hit.point) _d.subVectors(this.pos, hit.point); else _d.set(0, 0, 0);
    _d.y = 0;
    if (_d.lengthSq() > 1e-6) {
      _d.normalize();
      const yaw = this.yaw + this.head.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw);
      this.kickVP += (_d.x * s + _d.z * c) * amt * 24; this.kickVR -= (_d.x * c - _d.z * s) * amt * 24;
    }
    if (imp >= 280) { _c.set(this.pos.x, this.pos.y + 9.2, this.pos.z); this.game.fx.spawn('arc_spark', _c, null, 1.2); }
  }

  /** Called by dealDamage before the armour is reduced. */
  preHit(hit) {
    const p = this.game.player;
    let k = this.linkUp ? LINK.mul : 1;
    if (hit.source === p && p && (p.pos.y - this.pos.y > SHROUD.high || Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) > SHROUD.dist)) {
      k = Math.min(k, SHROUD.mul);
      if (hit.point) this._deflectFx(hit);
      if (this.shroudT <= 0 && !this.linkUp) { this.shroudT = SHROUD.sayEvery; const callout = _say(this.game); callout('SHROUD HOLDS: GO IN LOW AND CLOSE', '遮蔽場が有効：低空で接近して撃て', 'warn', 3); }
    }
    this.damageMul = k;
  }
  _deflectFx(hit) {
    if (this.deflectT > 0) return;
    this.deflectT = 0.09; _d.subVectors(hit.point, this.pos).setY(0.2).normalize(); this.game.fx.spawn('impact_energy', hit.point, _d, 1.8);
  }
  get linkUp() { return !!this.link && this.link.alive && this.link.spawned; }
  linkTo(e) {
    this.link = e; this.linkT = 0; this.damageMul = LINK.mul; this.linkSaid = false;
    const E = this.game.enemies;
    if (this.beam < 0 && E && E.sights) this.beam = E.sights.acquire();
  }
  _dropLink(loud = true) {
    this.damageMul = undefined; this.link = null;
    const E = this.game.enemies;
    if (this.beam >= 0 && E && E.sights) E.sights.release(this.beam);
    this.beam = -1;
    if (!loud || !this.alive) return;
    _c.set(this.pos.x, this.pos.y + 9.2, this.pos.z);
    this.game.fx.spawn('arc_spark', _c, null, 3); this.game.fx.spawn('iw_boss_overload', _c, null, 1.2);
    this.game.audio.play('stagger', { pos: this.pos, pitch: 1.2 });
    this.game.hud.callout('BARRIER DOWN', '障壁消失', 'good', 2.4);
  }
  _deflect(hit) {
    const G = this.game;
    if (hit.point) this._deflectFx(hit);
    if (!this.linkSaid) { this.linkSaid = true; G.hud.callout('RELAY SHIELDED: KILL THE LINK WALKER', '障壁展開中：リンク機を先に撃破せよ', 'warn', 3.4); }
  }
  _linkStep(dt) {
    if (this.deflectT > 0) this.deflectT -= dt;
    if (this.shroudT > 0) this.shroudT -= dt;
    if (!this.link) return;
    if (this.linkSaid) this.linkT += dt;
    if (!this.linkUp || this.linkT > LINK.max) { this._dropLink(); return; }
    const E = this.game.enemies;
    if (this.beam < 0 || !E || !E.sights) return;
    this.link.aimPoint(_p); _c.set(this.pos.x, this.pos.y + 9.2, this.pos.z);
    E.sights.set(this.beam, _p, _c, 0.75 + 0.25 * Math.sin(this.game.time * 23), LINK.width, LINK.color, LINK.px);
  }

  /** Stagger = generator overload: the head drops off target, sparks, the burst is lost. */
  onStagger(src) {
    super.onStagger(src);
    this.kickVP -= 2.2;
    _c.set(this.pos.x, this.pos.y + 9.2, this.pos.z);
    this.game.fx.spawn('arc_spark', _c, null, 2.2);
    this.game.audio.play('stagger', { pos: this.pos, pitch: 0.8 });
  }

  _kickStep(dt) {
    this.kickVP += (-this.kickP * 120 - this.kickVP * 11) * dt;
    this.kickVR += (-this.kickR * 120 - this.kickVR * 11) * dt;
    this.kickP += this.kickVP * dt; this.kickR += this.kickVR * dt;
    const droop = this.staggered ? 0.22 : 0;
    const hx = this.headRest.x + this.kickP + droop;
    this.head.rotation.x += (hx - this.head.rotation.x) * Math.min(1, dt * 20);
    this.head.rotation.z = this.headRest.z + this.kickR;
  }

  spawn(pos, yaw) {
    super.spawn(pos, yaw);
    this.loadout.reset();
    this.loadout.slots.R.cooldownT = this.rng.range(0.5, 2.5);
    this.loadout.slots.S.cooldownT = this.rng.range(2, 4);
    if (!this.collider) {
      _c.set(pos.x, pos.y + 4, pos.z);
      this.collider = this.game.physics.addBox(_c, _h, null, 'turret', { actor: this });
    }
    this.core.visible = true; this.waits = false; this.shroudT = 0;
    this.mode = 'aimed';
    this.suppressT = this.rng.range(RELAY_AI.suppressEvery[0], RELAY_AI.suppressEvery[1]);
    this.callT = this.rng.range(RELAY_AI.reinforce.delay[0], RELAY_AI.reinforce.delay[1]);
    this.calls = 0; this.engagedT = 0;
    this.kickP = this.kickR = this.kickVP = this.kickVR = 0;
    this.head.rotation.x = this.headRest.x; this.head.rotation.z = this.headRest.z;
    this.setState('idle');
    return this;
  }

  despawn() {
    this._dropLink(false);
    if (this.collider) { this.game.physics.removeCollider(this.collider); this.collider = null; }
    super.despawn();
  }

  onDeath(by) {
    super.onDeath(by);
    this._dropLink(false);
    this.core.visible = false;
    this.game.fx.spawn('explosion_large', this.aimPoint(_c), null, 1.3);
  }

  /** Suppressive burst: the aim point walks across the target's predicted path. */
  computeAim(key, speed, out) {
    super.computeAim(key, speed, out);
    if (key !== 'S') return out;
    const t = this.target, s = this.loadout.slots.S, A = RELAY_AI.suppress;
    const n = s.def.burst || 1;
    const u = s.burstLeft > 0 ? 1 - s.burstLeft / n : 0;            // 0 -> 1 across the burst
    _d.set(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const lat = (u - 0.5) * A.width * this.sweepSide;
    out.x += -_d.z * lat + this.trackVel.x * A.ahead;
    out.z += _d.x * lat + this.trackVel.z * A.ahead;
    out.y -= 1.5 + u * 1.5;                                          // rounds chew the ground around the feet
    return out;
  }

  onTellStart(cfg) { if (cfg === RELAY_AI.suppress) this.sweepSide = this.rng.chance(0.5) ? 1 : -1; }

  update(dt) {
    super.update(dt);
    if (this.anim) this.anim.update(dt);
    if (!this.alive) return;
    this._linkStep(dt);
    this._kickStep(dt);
    const A = RELAY_AI, t = this.target;
    const T = this.tele;
    if (T) T.time++;
    this.core.rotation.y += dt * 1.5;
    const dist = this.distanceToTarget();
    const los = this.losCached(dt, 0.4);
    if (t && !this.alerted && dist < A.wakeRange) this.alert(0.5);
    let headErr = 1;
    if (t && this.alerted) {
      this.engagedT += dt;
      const ty = wrapAngle(this.yawToTarget() - this.yaw);
      const d = wrapAngle(ty - this.head.rotation.y);
      this.head.rotation.y += Math.max(-A.headRate * dt, Math.min(A.headRate * dt, d));
      headErr = Math.abs(wrapAngle(ty - this.head.rotation.y));
      const pitch = Math.atan2(t.pos.y + t.aimHeight - (this.pos.y + 12), dist);
      this.barrel.rotation.x += (-Math.max(-0.5, Math.min(1.0, pitch)) - this.barrel.rotation.x) * Math.min(1, dt * 4);
    }
    // fire mode: suppressive sweeps at intervals, aimed bursts otherwise
    this.suppressT -= dt;
    if (this.fcPhase === 'idle') {
      if (this.suppressT <= 0 && this.loadout.slots.S.ready) { this.mode = 'suppress'; this.fcCfg = A.suppress; }
      else if (this.mode === 'suppress' && this.suppressT > 0) { this.mode = 'aimed'; this.fcCfg = A.aimed; }
    }
    const cfg = this.fcCfg;
    const can = !!t && !this.waits && this.alerted && !this.staggered && los && dist < cfg.range && headErr < cfg.facing;
    const pull = this.fireControl(dt, can, cfg);
    this._trig.R = pull && cfg.slot === 'R';
    this._trig.S = pull && cfg.slot === 'S';
    if (this._trig.S) {
      this.suppressT = this.rng.range(A.suppressEvery[0], A.suppressEvery[1]);
      if (T) T.suppress++;
    }
    this.loadout.update(dt, this._trig);

    // reinforcements
    const R = A.reinforce;
    if (t && this.alerted && this.calls < R.calls && dist < R.range && !this.waits) {
      this.callT -= dt * (this.ap < this.apMax * R.hurt ? 2 : 1);
      if (this.callT <= 0) { this.callT = R.every; this._callDrones(); }
    }
  }

  _callDrones() {
    const E = this.game.enemies, R = RELAY_AI.reinforce;
    if (!E || E.count('drone') >= R.cap) return;
    this.calls++;
    const n = Math.min(R.count, R.cap - E.count('drone'));
    for (let i = 0; i < n; i++) {
      const a = this.yaw + i * Math.PI + this.rng.sym(0.6);
      _p.set(this.pos.x + Math.sin(a) * 3, this.pos.y + 15, this.pos.z + Math.cos(a) * 3);
      const d = E.spawn('drone', { pos: _p, yaw: a });
      if (d && d.launch) d.launch(R.up + i * 4);
      this.game.fx.spawn('iw_launch', _p, null, 1.2);
    }
    playTell(this.game, 'relay_call', this.pos);
    this.game.audio.play('missile_launch', { pos: this.pos, pitch: 0.7 });
    const callout = _say(this.game);
    callout('RELAY LAUNCHING DRONES', '中継機 ドローン射出', 'warn', 2.2);
    const T = this.tele; if (T) { T.calls++; T.launched += n; }
  }
}
