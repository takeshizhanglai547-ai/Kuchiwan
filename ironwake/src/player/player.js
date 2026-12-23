// src/player/player.js — the player's mech: Actor + MechRig + MechMotor + Loadout
// (owner: movement designer; weapons hooks shared with the weapons artist).
//
// game.player (PlayerMech):
//   pos/vel/yaw (feet), ap/apMax, acs, motor (MechMotor), rig (MechRig), controller,
//   loadout (weapons.js Loadout: slots R, L, LB, RB), repairKits, godmode
//   rigId / rigSpec / fit                which rig this is (rigs.js) and the sizes measured on its model (fit.js)
//   getAimOrigin(out) / getAimDir(out)   camera pivot + aim direction (reticle ray)
import * as THREE from 'three';
import { Actor, TEAM_PLAYER } from '../game/actor.js';
import { MechRig, makePose } from '../mech/rig.js';
import { MechMotor } from '../mech/motor.js';
import { MOVE, CEILING } from './tuning.js';
import { RIGS, DEFAULT_RIG, TEST_RIG, rigId, rigMove, rigLoadout, fullName } from './rigs.js';
import { fitRig, REF } from './fit.js';
import { readPrefs } from '../core/prefs.js';
import { PlayerController } from './controller.js';
import { MoveFx } from './movefx.js';
import { Loadout } from '../weapons/weapons.js';
import { leadPoint } from '../weapons/lockon.js';
import { makeHit } from '../core/physics.js';
import { AcsGauge } from '../game/damage.js';
import { EnergyGauge } from '../mech/energy.js';
import { resetRigState } from './rigreset.js';

/** The reference rig in the old shape (tools and tests read it). The per-rig numbers live in rigs.js. */
export const PLAYER_STATS = {
  name: fullName(RIGS.ironwake),    // callsign WAKE-01 (docs/AC6_BENCHMARK.md §5)
  ap: RIGS.ironwake.ap,
  acs: RIGS.ironwake.acs,
  repairKits: RIGS.ironwake.repairKits,
  repairAmount: RIGS.ironwake.repairAmount,   // fraction of max AP
  aimHeight: REF.aimHeight,
};

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3();
const _hit = makeHit();
const _thrust = new THREE.Vector3();
const _repairEvt = { kitsLeft: 0 };
const _guardEvt = { point: null, weapon: '' };

export class PlayerMech extends Actor {
  constructor(game) {
    super(game, {
      type: 'player', name: PLAYER_STATS.name, team: TEAM_PLAYER, ap: PLAYER_STATS.ap, acs: PLAYER_STATS.acs,
      radius: MOVE.radius, height: MOVE.height, aimHeight: PLAYER_STATS.aimHeight,
    });
    this.motor = new MechMotor(MOVE, game.physics);
    this.controller = new PlayerController(game, this);
    this.pose = makePose();
    this.pose.accelLocal = new THREE.Vector3();
    this.moveFx = new MoveFx(game);
    this.rig = null;
    this.repairCooldown = 0;
    this.godmode = false;
    this.fxT = 0;
    this.guardT = 0;         // s until the gate shield is up again
    this.guardUp = false;    // CARACAL: the shield covers the front right now (HUD)
    this.configure('ironwake');
  }

  /** Take on a rig's numbers (rigs.js). The model comes with attachRig(). */
  configure(id) {
    const R = RIGS[id];
    this.rigId = id; this.rigSpec = R; this.name = fullName(R);
    this.apMax = R.ap; this.ap = Math.min(this.ap, R.ap);
    this.acs = new AcsGauge(R.acs);
    this.motor.cfg = rigMove(id); this.motor.en = new EnergyGauge(this.motor.cfg.en);
    this.loadout = new Loadout(this.game, this, rigLoadout(id));
    this.missileLockTime = R.missileLockTime;
    this.repairKits = R.repairKits;
    this.radius = this.body.radius = R.radius;
    this.guardAp = this.guardAcs = undefined;
  }

  attachRig(rig) {
    this.rig = rig;
    this.fit = fitRig(rig, this.rigSpec);      // before the first pose: sizes come from the standing model
    this.height = this.body.height = this.fit.height; this.body.offsetY = this.height * 0.5;
    this.aimHeight = this.fit.aimHeight;
    this.root.add(rig.root);
  }

  resetForSession(spawn) {
    this.spawn(spawn.pos, spawn.yaw);
    this.motor.reset(spawn.pos, spawn.yaw);
    this.controller.reset(spawn.yaw);
    this.loadout.reset();
    this.repairKits = this.rigSpec.repairKits;
    this.guardT = 0; this.guardUp = false; this.guardAp = this.guardAcs = undefined;
    this.repairCooldown = 0; this.ceilT = 0;
    this.invulnerable = this.godmode;
    this.root.visible = true;
    // animation clocks / smoothed aim / recoil of the persistent rig feed the muzzle positions:
    // anything left over makes identical replays drift (rigreset.js)
    this.fxT = 0;
    const p = this.pose;
    p.velLocal.set(0, 0, 0); p.accelLocal.set(0, 0, 0);
    p.grounded = true; p.airTime = 0; p.mode = 'idle'; p.skid = 0; p.abCharge = 0; p.aimPitch = 0; p.aimYaw = 0;
    resetRigState(this.rig);
    this.moveFx.reset();
    this.moveFx.register();
  }

  // ---- owner interface for weapons -------------------------------------------
  getMuzzle(key, outPos, outDir) { return this.rig.getMuzzle(key, outPos, outDir); }
  /** Orbit point of the aim; slides sideways with the duel framing (camera.js side), so that a bearing taken
   *  from here is the one that puts the target under the reticle. */
  getAimOrigin(out) {
    const s = (this.game.cam && this.game.cam.side) || 0, y = this.controller.aimYaw;
    return out.set(this.pos.x - Math.cos(y) * s, this.pos.y + this.fit.pivotHeight, this.pos.z + Math.sin(y) * s);
  }
  /** The rig's own eye (line of sight checks). */
  getEye(out) { return out.set(this.pos.x, this.pos.y + this.fit.eyeHeight, this.pos.z); }
  getAimDir(out) { return this.controller.aimDir(out); }
  getLockTarget() { return this.game.lockon ? this.game.lockon.target : null; }
  getMissileTargets() { return this.game.lockon ? this.game.lockon.missileLocks : null; }
  getAimPoint(key, speed, out) {
    const t = this.getLockTarget();
    if (t && t.alive) {
      this.rig.getMuzzle(key, _o, null);
      return leadPoint(_o, t, speed, out);
    }
    // Point under the reticle (ray from the camera along the aim).
    if (!this.game.cam.getAimRay || !this.game.cam.getAimRay(_o, _d)) { this.getAimOrigin(_o); this.getAimDir(_d); }
    const dist = this.game.physics.raycast(_o, _d, 700, _hit) ? _hit.dist : 700;
    return out.copy(_o).addScaledVector(_d, Math.max(dist, 20));
  }
  onWeaponFired(key, def) {
    if (this.rigSpec.shield) this.guardT = this.rigSpec.shield.lower;
    if (this.rig) this.rig.kickRecoil(key, def.recoil || 0.2);
    if (def.shake) this.game.cam.shake(def.shake);
    if (def.camRecoil && this.game.cam.recoil) this.game.cam.recoil(def.camRecoil[0], def.camRecoil[1]);
  }

  // ---- damage hooks ------------------------------------------------------------
  /** Gate shield (CARACAL): called by dealDamage before the hit is applied. */
  preHit(hit) {
    const S = this.rigSpec.shield;
    if (!S) return;
    this.guardAp = this.guardAcs = undefined;
    if (!this.guardUp || hit.weapon === 'slag') return;
    let x, z;
    if (hit.dir && (hit.dir.x || hit.dir.z)) { x = -hit.dir.x; z = -hit.dir.z; }
    else if (hit.point) { x = hit.point.x - this.pos.x; z = hit.point.z - this.pos.z; } else return;
    const l = Math.hypot(x, z);
    if (l < (hit.dir ? 1e-3 : this.radius)) return;
    if ((x * Math.sin(this.yaw) + z * Math.cos(this.yaw)) / l < Math.cos(S.arc * Math.PI / 180)) return;
    this.guardAp = 1 - S.damage; this.guardAcs = 1 - S.impact;
    this.game.audio.play('impact_metal', { pos: this.pos, volume: 0.8, pitch: 0.7 });
    _guardEvt.point = hit.point || null; _guardEvt.weapon = hit.weapon || '';
    this.game.events.emit('player:guard', _guardEvt);
  }
  onHit(hit, res) {
    super.onHit(hit, res);
    if (res.damage > 0) {
      if (hit.point) this.game.hud.damageFrom(hit.point);
      this.game.cam.shake(Math.min(0.5, 0.05 + res.damage / 2500));
      this.game.audio.play('damage_taken');
    }
  }
  onStagger() {
    this.motor.stagger(this.acs.cfg.staggerTime);
    this.game.hud.callout('STAGGERED', '体勢崩壊', 'warn');
    this.game.audio.play('stagger');
  }
  onDeath() {
    this.motor.disabled = true;
    this.game.fx.spawn('explosion_large', this.aimPoint(_v), null, 1.6);
    this.game.audio.play('explosion_large', { pos: _v });
    this.game.cam.shake(1);
  }

  // ---- per step ----------------------------------------------------------------
  step(dt) {
    const game = this.game;
    this.preStep();
    super.update(dt);
    const ctl = this.controller, m = this.motor;
    if (this.alive) ctl.update(dt);
    else { ctl.intent.move.set(0, 0, 0); ctl.intent.qb = ctl.intent.jump = ctl.intent.jumpPressed = ctl.intent.abToggle = ctl.intent.boostToggle = false; }
    m.step(dt, ctl.intent);
    if (this.alive) this._ceiling(dt, m);
    this.pos.copy(m.pos);
    this.vel.copy(m.vel);
    this.yaw = m.yaw;

    this.syncSim(); // world-space muzzles/nozzles must follow the sim, not the render

    // Rig pose
    if (this.rig) {
      const p = this.pose;
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      // local: +x = mech left (cos, 0, -sin), +z = forward (sin, 0, cos)
      p.velLocal.set(m.vel.x * cy - m.vel.z * sy, m.vel.y, m.vel.x * sy + m.vel.z * cy);
      p.accelLocal.set(m.accel.x * cy - m.accel.z * sy, m.accel.y, m.accel.x * sy + m.accel.z * cy);
      p.grounded = m.grounded;
      p.airTime = m.airTime;
      p.mode = m.mode;
      p.skid = m.skid;
      p.abCharge = m.abActive ? m.abCharge : 0;
      p.aimPitch = ctl.aimPitch;
      let yawOff = ctl.aimYaw - this.yaw;
      yawOff = Math.atan2(Math.sin(yawOff), Math.cos(yawOff));
      p.aimYaw = yawOff;
      this.rig.setThrust(this._thrustVector(p, m, _thrust), this._thrustAmount(m));
      this.rig.update(dt, p);
    }

    // Gate shield: up again `lower` s after the last shot; a swinging blade keeps it down
    if (this.rigSpec.shield) {
      if (this.loadout.slots.L.bladePhase) this.guardT = this.rigSpec.shield.lower;
      else if (this.guardT > 0) this.guardT -= dt;
      this.guardUp = this.alive && !m.staggered && m.mode !== 'ab' && !(this.guardT > 0);
    }

    // Weapons (not while staggered / dead)
    const canFire = this.alive && !m.staggered;
    this.loadout.update(dt, canFire ? ctl.triggers : null);

    // Repair kit
    if (this.repairCooldown > 0) this.repairCooldown -= dt;
    if (this.alive && ctl.repair && this.repairKits > 0 && this.repairCooldown <= 0 && this.ap < this.apMax) {
      this.repairKits--;
      this.repairCooldown = 1.0;
      this.ap = Math.min(this.apMax, this.ap + Math.round(this.apMax * this.rigSpec.repairAmount));
      game.audio.play('repair');
      game.hud.callout('REPAIR', `修復キット 残り${this.repairKits}`, 'info');
      _repairEvt.kitsLeft = this.repairKits;
      game.events.emit('player:repair', _repairEvt);
    }

    this._movementFeedback(dt);
  }

  /** Thin air over the pier: the higher above CEILING.from, the less the boosters lift and the more they burn. */
  _ceiling(dt, m) {
    const C = CEILING, h = m.pos.y - this.game.physics.groundHeight(m.pos.x, m.pos.z);
    if (this.ceilT > 0) this.ceilT -= dt;
    if (m.grounded || h <= C.from) return;
    const k = Math.min(1, (h - C.from) / (C.to - C.from)), cap = C.rise * (1 - k) * (1 - k) - C.sink * k;
    if (m.vel.y > cap) m.vel.y += (cap - m.vel.y) * (1 - Math.exp(-dt / C.tau));
    if (m.hovering) m.en.drain(C.enDrain * k * dt);
    if (k > 0.25 && !(this.ceilT > 0)) {
      this.ceilT = C.warnEvery;
      this.game.hud.callout('ALTITUDE LIMIT: FLAK CEILING', '高度限界：対空砲火圏', 'warn', 1.6);
      this.game.audio.play('en_depleted', { volume: 0.5, pitch: 1.35 });
    }
  }

  /**
   * Local thrust direction for the nozzle flames: the direction the boosters PUSH. Mostly the
   * travel direction, bent toward the acceleration (so braking fires the retro nozzles and a
   * hard turn lights the outside ones); straight up while hovering / jumping.
   */
  _thrustVector(p, m, out) {
    const v = p.velLocal, a = p.accelLocal;
    const sp = Math.hypot(v.x, v.z);
    if (m.mode === 'hover' || (m.mode === 'air' && m.vel.y > 5)) return out.set(v.x * 0.15, 12, v.z * 0.15);
    if (m.mode === 'ab') return m.abCharging ? out.set(0, 0.15, 1) : out.set(v.x, v.y, v.z);
    if (m.mode === 'qb' || m.mode === 'lunge') return out.set(v.x, 0, v.z);
    // blend travel direction with horizontal acceleration (units: accel of 120 m/s^2 ~ 1)
    const ax = a.x / 120, az = a.z / 120;
    out.set(sp > 1 ? v.x / sp : 0, 0, sp > 1 ? v.z / sp : 0);
    out.x += ax * 1.4; out.z += az * 1.4;
    return out;
  }

  _thrustAmount(m) {
    switch (m.mode) {
      case 'qb': case 'lunge': return 1;
      case 'ab': return m.abCharging ? 0.25 + 0.55 * m.abCharge : 1;
      case 'boost': return m.skid > 0.2 ? 0.75 : 0.5;
      case 'hover': return 0.85;
      case 'air': return m.vel.y > 5 ? 0.55 : (m.boostOn && m.speedH > 40 ? 0.3 : 0);
      case 'walk': case 'idle': return m.skid > 0.2 ? 0.6 : 0;
      default: return 0;
    }
  }

  _movementFeedback(dt) {
    const game = this.game, f = this.motor.flags, m = this.motor, mfx = this.moveFx;
    // Camera reactions (FOV punch, shake, dip) read the same motor flags in camera.js.
    if (f.qb) {
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      if (this.rig) this.rig.qbTwitch(f.qb.x * cy - f.qb.z * sy, f.qb.x * sy + f.qb.z * cy);
      _v.set(this.pos.x - f.qb.x * 2.5, this.pos.y + 6, this.pos.z - f.qb.z * 2.5);
      _d.copy(f.qb).negate();
      game.fx.spawn('qb_burst', _v, _d);
      mfx.qb(this, f.qb);
      game.audio.play('qb', { pos: this.pos });
      game.events.emit('player:qb', f);
    }
    if (f.jumped) {
      game.audio.play('jump', { pos: this.pos });
      game.fx.spawn('dust_kick', this.pos, null, 1.2);
      mfx.land(this, 10);
    }
    if (f.landed > 4) {
      if (this.rig) this.rig.landImpact(f.landed / 32);
      mfx.land(this, f.landed);
      game.audio.play('land', { pos: this.pos, volume: Math.min(1, f.landed / 30) });
    }
    if (f.abStart) game.audio.play('ab_start', { pos: this.pos });
    if (f.abLaunch) {
      if (this.rig) this.rig.launchKick();
      mfx.abLaunch(this, m.abDir);
      game.audio.play('qb', { pos: this.pos, pitch: 0.7 });
    }
    if (f.enDepleted) { game.audio.play('en_depleted'); game.hud.callout('EN DEPLETED', 'エネルギー切れ', 'warn'); }

    mfx.step(dt, this);

    // Nozzle exhaust particles (rate-limited)
    this.fxT -= dt;
    if (this.fxT <= 0 && this.rig) {
      this.fxT = 1 / 30;
      if (m.mode === 'ab' || m.mode === 'qb' || m.mode === 'boost' || m.mode === 'hover') {
        const name = m.mode === 'ab' && !m.abCharging ? 'ab_trail' : 'boost_flame';
        for (const nz of this.rig.nozzles) {
          if (nz.level < 0.25) continue;
          nz.node.getWorldPosition(_v);
          nz.node.getWorldDirection(_d).negate(); // getWorldDirection = +Z; exhaust = -Z
          game.fx.spawn(name, _v, _d, nz.level);
        }
      }
    }
  }
}

/** Which rig a visit starts with: ?rig=, else the saved choice, else the default (tests: the reference rig). */
export function startRig(params) {
  const fallback = params.test ? TEST_RIG : rigId(readPrefs().rig, DEFAULT_RIG);
  // an art preview of the RIG-07 slot (?asset.mech_player=...) means the RIG-07 slot
  const preview = typeof location !== 'undefined' && new URLSearchParams(location.search).has('asset.mech_player');
  return rigId(params.rig, preview ? 'ironwake' : fallback);
}

export default function playerSystem(game) {
  let player = null, want = '', job = null;

  /** Load `want`, build it, trade it for the current model, then free the old one. Only one rig's GLB is held. */
  async function swap() {
    let ok = false;
    while (want !== player.rigId) {
      const id = want, spec = RIGS[id];
      const rig = await MechRig.create(game, spec.asset, { palette: 'player' });
      if (want !== id) { rig.dispose(); await game.assets.release(spec.asset); continue; }   // the player moved on
      const old = player.rig, oldAsset = player.rigSpec.asset;
      dropCopies(old);
      player.rig = null;
      player.configure(id);
      player.attachRig(rig);
      if (old) old.dispose();
      await game.assets.release(oldAsset);
      if (game.arena && game.arena.spawns) { player.resetForSession(game.arena.spawns.player); rig.update(0, player.pose); player.syncVisual(1); }
      if (game.cam.snap) game.cam.snap();
      if (game.fx.ghosts) { game.fx.ghosts.trigger(rig.root, 0); game.fx.ghosts.clear(); }        // afterimage meshes: build now, not in the first dodge
      game.events.emit('player:rig', { id, rig });
      ok = true;
    }
    return ok;
  }
  /** Afterimages keep pooled meshes per rig root (fx/ghost.js): a rig that leaves takes its set with it. */
  function dropCopies(old) {
    const G = game.fx && game.fx.ghosts, set = old && G && G.sets && G.sets.get(old.root);
    if (!set) return;
    for (const s of set) { s.mat.dispose(); game.scene.remove(s.group); s.pairs.length = 0; }
    G.sets.delete(old.root);
  }

  const api = {
    name: 'player',
    order: 100,
    async init(g) {
      player = new PlayerMech(g);
      want = startRig(g.params);
      player.configure(want);
      const rig = await MechRig.create(g, player.rigSpec.asset, { palette: 'player' });
      player.attachRig(rig);
      g.player = player;
      /**
       * game.setRig(id) -> Promise<boolean>: change the player's rig (title, briefing, rig select). Resolves when
       * the new one stands on the pad; calls made meanwhile win over it. Refused during a sortie.
       * game.rigBusy: a change is under way.
       */
      g.setRig = (id) => {
        if (g.state === 'playing' || g.state === 'paused') return Promise.resolve(false);
        want = rigId(id, player.rigId);
        if (!job) job = swap().finally(() => { job = null; });
        return job;
      };
      Object.defineProperty(g, 'rigBusy', { get: () => !!job, configurable: true });
      // Park it at the spawn so the title screen has something to show.
      if (g.arena && g.arena.spawns) player.resetForSession(g.arena.spawns.player);
    },
    reset(g) {
      const sp = g.arena && g.arena.spawns ? g.arena.spawns.player : { pos: new THREE.Vector3(), yaw: 0 };
      player.resetForSession(sp);
      if (player.rig) player.rig.update(0, player.pose);
    },
    update(dt) {
      if (!player || !player.spawned) return;
      player.step(dt);
    },
    frame(alpha) {
      if (player && player.spawned) player.syncVisual(alpha);
    },
    dispose() { if (player) { player.rig && player.rig.dispose(); player.dispose(); } },
  };
  return api;
}
