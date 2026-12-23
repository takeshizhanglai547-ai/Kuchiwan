// src/enemies/heavy.js — HV-9 "BULWARK" (バルワーク), Grauwerk's siege walker and the act 3 mid-boss
// (owner: enemy AI designer). A 16 m mobile blast furnace behind a split dozer mantlet.
//
// THE FIGHT
//   ARMOUR     mantlet leaves (parts shield_L/R): rounds are shrugged off (x0.1) while the mantlet's
//              own strength drains; it is torn off at 0 or at 50 % AP. The hull is plated (x0.6).
//              The RADIATOR BANK on the back takes 1.8x the hull rate and builds stagger twice as fast.
//              While the leaves swing OPEN for a gun sweep the furnace door behind them is exposed.
//   MOVEMENT   slow stomping walk (heavyanim.js gait), always turning the mantlet toward the player at
//              a rate any quick boost outruns: getting behind it is the answer to the armour.
//   ATTACKS    one at a time, each behind a readable tell (never under TELL_MIN s) and with one clear way out:
//     sweep    leaves open, guns spin up, two sight lines; a fire curtain crosses the player once (P2: twice)
//              -> quick boost through it, or rise over it; the open door is the punish window
//     mortar   tubes slew, alarm; 5-8 shells, each with a ground ring that closes in as it falls -> keep moving
//     ram      mantlet lowers, tracks rev, lane painted on the slab; charges past the player and skids
//              -> sidestep; its back stays exposed. Baited into a wall it nearly staggers itself AND
//              bursts the radiator housing: EXPOSED s of extra damage from behind.
//              P2: the BACKHAND, it slews round after the skid and rams once more
//     stomp    (close) rears up over a lit footprint; a shock ring rolls outward -> jump it
//     swarm    P2: twelve missiles straight up, then down -> quick boost late
//   PHASE 2    at 50 % AP: leaves jettisoned, vents glow, everything faster, shorter gaps
//   DEATH      multi-stage collapse: cook-offs, front legs buckle, magazine, hull on its belly
// Damage zones are applied in onHit (before the kill / stagger checks of game/combat.js), so the
// shared damage code stays untouched. Deterministic: rng stream 'ai' for decisions, 'heavy_fx' for looks.
// Events: heavy:intro, heavy:shield-break, heavy:phase, heavy:down  { enemy, phase? }
import * as THREE from 'three';
import { Enemy, burntMaterial } from './enemy.js';
import { burnModel } from './models.js';
import { playTell, wrapAngle } from './ai.js';
import { HeavyAnimator } from './heavyanim.js';
import { MARK } from './heavyfx.js';
import { Loadout, WEAPONS } from '../weapons/weapons.js';
import { makeContact } from '../core/physics.js';
import { dealDamage, dealSplash } from '../game/combat.js';
import { TEAM_ENEMY } from '../game/actor.js';

// AP is the final value (the encounter table adds nothing): 60-90 s for the bots in the act.
export const HEAVY_STATS = {
  name: 'HV-9 BULWARK', nameJp: 'バルワーク',
  ap: 30000, acs: { max: 4400, decayDelay: 1.4, decayRate: 0.09, staggerTime: 3.4 },
  shield: 8000,                      // strength of the mantlet (raw damage it soaks before it is torn off)
  radius: 6, height: 14, aimHeight: 7.5,
  blade: 0.7,                        // the hull is too thick for a full cut
  // damage / impact multipliers per zone
  // `braced` = the hull while the mantlet still hangs: rounds skip off it. Two ways in: shoot the mantlet
  // off, or bait the ram into something solid and hit the burst radiator
  zones: {
    hull: [0.6, 0.75], braced: [0.25, 0.5], shield: [0.1, 0.2], furnace: [0.95, 1.0], radiator: [1.08, 1.6],
  },
};
export const HEAVY_AI = {
  phases: [
    { walk: 9, turn: 0.95, range: [28, 58], gap: [0.35, 0.8],
      w: { sweep: 4, mortar: 2, ram: 6, stomp: 6, swarm: 0 }, cd: { sweep: 5, mortar: 7, ram: 7, stomp: 5, swarm: 7 } },
    { walk: 11, turn: 0.95, range: [24, 52], gap: [0.25, 0.6],
      w: { sweep: 4, mortar: 2, ram: 7, stomp: 6, swarm: 2.8 }, cd: { sweep: 4.5, mortar: 6.5, ram: 6, stomp: 4, swarm: 8 } },
  ],
  tell: { sweep: [1.05, 0.85], mortar: [1.1, 0.9], ram: [1.25, 1.0], stomp: [0.85, 0.72], swarm: [0.9, 0.9] },
  intro: 3.6, phaseT: 2.1, phase2At: 0.5,
  // two passes: the first at the height he had, the second at the height he has. `under` = mortar rounds
  // that fall behind the curtain, so stepping out of one means looking at the other
  sweep: { time: [1.75, 1.6], arc: 0.42, track: 0.6, rps: 12, range: 175, close: 0.8, under: [3, 4] },
  mortar: { shells: [5, 8], every: [0.34, 0.24], flight: 1.35, radius: 10, damage: 700, impact: 480, spread: 17, min: 26,
    lead: [1, 0.45, 0.85, 0.2], leadMax: 115, burn: 2.6 },   // `lead`: share of the flight time, round by round; burn = s the crater stays on fire
  ram: { speed: [48, 58], accel: 85, steer: 0.36, lead: 0.55, over: 22, min: 24, max: 125, brake: 46, half: 8.0, front: 12.5, top: 9.5,
    damage: 1450, impact: 1350, push: 46, recover: [1.7, 1.25], crash: 1500 },
  stomp: { range: 62, speed: 58, reach: [84, 92], band: 3.2, clear: 2.3, damage: 650, impact: 900, foot: 12, footDamage: 700, again: 0.42, recover: 0.9 },
  swarm: { recover: 0.5 },
  // P2: chance of the second ram, its longer tell (it has to turn round first)
  backhand: { chance: 0.6, tell: 1.75, turn: 2.3, lock: 0.45, min: 26, max: 105 },
  // radiator housing burst open by a crash: seconds, AP damage multiplier, mantlet strength lost
  exposed: { time: 5, mul: 1.67, shield: 2600 },
  // a rig hanging above `high` m draws the shoulder cells in either phase
  flak: { high: 34, weight: 9 },
  blockedHint: 1000,                 // raw damage wasted on the armour before LEDGER says how to get through
  hullR: 7.2, hullTop: 10.5,         // the player is pushed out of this cylinder
  lampLag: 0.55, turnBehind: 1.35,
  stuck: { every: 2.4, min: 1.8, detour: 3 },
};
export const TELL_MIN = 0.7;

const ATTACKS = ['sweep', 'mortar', 'ram', 'stomp', 'swarm'];
const PARTS = ['body', 'head', 'mortar', 'tubes', 'gun_L', 'gun_R', 'spin_L', 'spin_R', 'shield_L', 'shield_R', 'radiator', 'vents',
  'leg_FL', 'leg_FR', 'leg_RL', 'leg_RR', 'strut_FL', 'strut_FR', 'strut_RL', 'strut_RR', 'foot_FL', 'foot_FR', 'foot_RL', 'foot_RR'];
const SHELLS = 10, WAVES = 3;
const GRAVITY = 30;
const DETOURS = [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.1, -2.1, 2.8];

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _n = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _hit = { hit: false, dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), collider: null, body: null, ground: false };
const _o = { scale: 1, vel: null }, _sfx = { pos: null, pitch: 1, volume: 1 };
const _dmg = { damage: 0, impact: 0, direct: true, splashFrac: undefined, point: new THREE.Vector3(), dir: new THREE.Vector3(), source: null, weapon: '' };
const _splash = { damage: 0, impact: 0, source: null, weapon: 'heavy_mortar' };

function newLog() {
  const z = () => ({ sweep: 0, mortar: 0, ram: 0, stomp: 0, swarm: 0 });
  return { engagedAt: -1, time: 0, attacks: z(), connected: z(), hits: z(), dmg: z(), tellLead: z(), shieldBrokenAt: -1, phase2At: -1, staggers: [], crashes: 0,
    stucks: 0, maxStill: 0, zone: { hull: 0, braced: 0, shield: 0, furnace: 0, radiator: 0 }, walked: 0, distSum: 0, steps: 0, timeline: [] };
}

export class Heavy extends Enemy {
  constructor(game, template) {
    const S = HEAVY_STATS;
    super(game, { type: 'heavy', name: S.name, ap: S.ap, acs: S.acs, radius: S.radius, height: S.height, aimHeight: S.aimHeight,
      corpseTime: Infinity, trackTau: 0.25, leadFactor: 0.9, deathBig: true });
    this.nameJp = S.nameJp;
    this.fcCfg = { ...this.fcCfg, sight: false };
    this.shieldMax = S.shield;
    this.model = template.clone();
    this.root.add(this.model);
    this.anim = new HeavyAnimator(this.model, this);
    this.p = this.anim.p;
    const N = (n) => this.model.getObjectByName(n) || this.model;
    this.muzzles = { G0: N('muzzle_GL'), G1: N('muzzle_GR'), M0: N('muzzle_M0'), M1: N('muzzle_M1'), LB: N('muzzle_SL'), S1: N('muzzle_SR') };
    this.nodes = { vents: N('vents'), rad: N('radcore'), lamps: N('lamps'), head: N('head'), tubes: N('tubes') };
    // broadphase capsule wide enough for the mantlet; splash and fuses measure from the hull (body.surface)
    this.setupHitVolumes(this.model, PARTS, template, { radius: 11, height: 18, offsetY: 9 });
    this.body.surface = 6.8;
    this.loadout = new Loadout(game, this, { LB: 'heavy_missile', RB: 'heavy_flak' });
    this._trig = { LB: false, RB: false };
    this._one = [null];
    this.contact = makeContact();
    this.home = new THREE.Vector3();
    this.fxRng = game.rng.stream('heavy_fx');
    this.gunSights = [-1, -1];
    this.gunAim = new THREE.Vector3(); this.lampPt = new THREE.Vector3(); this.lampFrom = [new THREE.Vector3(), new THREE.Vector3()];
    this.shells = []; for (let i = 0; i < SHELLS; i++) this.shells.push({ on: false, x: 0, y: 0, z: 0, t: 0, r: 8 });
    this.waves = []; for (let i = 0; i < WAVES; i++) this.waves.push({ on: false, r: 0, x: 0, y: 0, z: 0, hit: false, max: 50, fxT: 0, delay: 0 });
    // the ACS gauge is fed from onHit, where the struck zone is known (combat.js reads res.staggered afterwards)
    const acs = this.acs; this._addImpact = acs.addImpact.bind(acs);
    acs.addImpact = () => false;
    this.log = newLog();
    this._resetBrain();
  }

  get fx3() { const E = this.game.enemies; return E ? E.heavyFx : null; }
  get shieldFrac() { return Math.max(0, this.shieldHp / this.shieldMax); }
  get shieldUp() { return !this.shieldGone; }
  /** Leaves far enough apart that the furnace door is exposed. */
  get isOpen() { return this.anim.s.open > 0.45; }
  get fightTime() { return this.log.engagedAt < 0 ? 0 : this.game.time - this.log.engagedAt; }

  _resetBrain() {
    this.burnt = null;
    this.phase = 0; this.atk = null; this.atkStage = ''; this.atkT = 0; this.gapT = 1.4; this.atkN = 0; this.lastAtk = '';
    this.cd = { sweep: 1, mortar: 2.5, ram: 2.5, stomp: 0, swarm: 1 };
    this.shieldHp = this.shieldMax; this.shieldGone = false;
    this._apSeen = this.ap; this.yawRate = 0; this.stepX = this.stepZ = 0;
    this.speed = 0; this.moveDir = new THREE.Vector3(0, 0, 1); this.navT = 0; this.navA = 0; this.strafe = 1; this.strafeT = 4; this.blockN = 0;
    this.stuckT = 0; this.detourT = 0; this.stuckPos = this.stuckPos || new THREE.Vector3(); this.wantMove = false; this.stillT = 0;
    this.gunT = 0; this.gunN = 0; this.sweepA = 0; this.sweepDir = 1; this.sweepB = 0; this.sweepN = 0; this.rotT = 0; this.sightK2 = 0;
    this.exposeT = 0; this.again = false;
    this.usedAt = { sweep: 0, mortar: 0, ram: 0, stomp: 0, swarm: 0 };
    this.under = 0; this.underT = 0; this.volN = 0; this.blocked = 0; this.dullT = 0; this.salvo = 'LB';
    this.ramDir = this.ramDir || new THREE.Vector3(); this.ramDone = false; this.ramLeft = 0; this.ramYaw = 0; this.skidYaw = 0; this.laneK = 0; this.laneLen = 0;
    this.behindT = 0; this.fxT = 0; this.steamT = 0; this.deflectT = 0; this.stage = 0; this.smokeT = 0; this.heat = 0; this.transT = 0; this._noLos = 0;
    for (const s of this.shells) s.on = false;
    for (const w of this.waves) w.on = false;
  }

  spawn(pos, yaw) {
    super.spawn(pos, yaw);
    this.home.copy(pos);
    this._resetBrain();
    this.log = newLog();
    const p = this.p, s = this.anim.s;
    Object.assign(p, { crouch: 2.1, pitch: 0.05, roll: 0, open: 0, headYaw: 0, headPitch: 0.12, mortarYaw: 0, tube: 0.55, rear: 0, tracks: false, spin: 0, vents: 0.02, core: 0.1 });
    for (const k of ['crouch', 'pitch', 'open', 'headYaw', 'headPitch', 'mortarYaw', 'tube', 'rear', 'spin', 'vents', 'core']) s[k] = p[k];
    this.anim.lampK = 0;
    this.anim.plant();
    this.game.scene.add(this.anim.loose);
    const E = this.game.enemies;
    for (let i = 0; i < 2; i++) if (this.gunSights[i] < 0 && E && E.sights) this.gunSights[i] = E.sights.acquire();
    this.lampPt.set(pos.x + Math.sin(yaw) * 30, pos.y, pos.z + Math.cos(yaw) * 30);
    this.alerted = true;
    this.invulnerable = true;
    this.loadout.reset();
    this.setState('intro');
    this._emit('heavy:intro');
    this._sound('heavy_intro', this.pos, 1, 1);
    this.anim.update(1 / 60);
    return this;
  }

  // ---------------------------------------------------------------- weapon owner
  getMuzzle(key, outPos, outDir) {
    if (key === 'RB') return super.getMuzzle(this.loadout.slots.RB.shots & 1 ? 'S1' : 'LB', outPos, outDir);
    if (key === 'LB' && (this.loadout.slots.LB.shots & 1)) return super.getMuzzle('S1', outPos, outDir);
    return super.getMuzzle(key, outPos, outDir);
  }
  getMissileTargets() { const t = this.target; if (!t) return null; this._one[0] = t; return this._one; }

  // ---------------------------------------------------------------- damage zones
  /** Which armour did this hit land on? */
  zoneOf(hit) {
    const blade = hit.weapon && hit.weapon.indexOf('blade') === 0, direct = hit.splashFrac === undefined;
    const part = direct && !blade && this.hitVol ? this.hitVol.partHit() : null;
    if (part) {
      if (part === 'radiator') return 'radiator';
      if (part === 'shield_L' || part === 'shield_R') return 'shield';
      if (this.isOpen && (part === 'vents' || part === 'body') && hit.point && this._bearing(hit.point) > 0.6) return 'furnace';
      return this.shieldGone || this.staggered ? 'hull' : 'braced';
    }
    const from = blade && hit.source ? hit.source.pos : hit.point;
    const hull = this.shieldGone || this.staggered ? 'hull' : 'braced';
    if (!from) return hull;
    const c = this._bearing(from);
    if (c < -0.55) return 'radiator';
    if (c > 0.62 && from.y - this.pos.y < 11) return this.isOpen ? 'furnace' : this.shieldGone ? 'hull' : 'shield';
    return hull;
  }
  /** cos of the angle between our heading and the direction to a point (1 = dead ahead). */
  _bearing(p) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, l = Math.hypot(dx, dz);
    return l < 1e-3 ? 1 : (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / l;
  }

  onHit(hit, res) {
    const S = HEAVY_STATS, zone = this.zoneOf(hit), z = S.zones[zone], raw = res ? res.damage : 0;
    if (res && this.alive) {
      if (!this.invulnerable) {
        const before = this._apSeen, ap = Math.max(0, before - Math.round(raw * z[0] * (zone === 'radiator' && this.exposeT > 0 ? HEAVY_AI.exposed.mul : 1) * (hit.weapon && hit.weapon.indexOf('blade') === 0 ? S.blade : 1)));
        this.ap = ap; res.damage = before - ap; res.killed = ap <= 0;
        this.log.zone[zone] += res.damage; this.weakHit = zone === 'radiator' || zone === 'furnace';
        if (zone === 'braced' || zone === 'shield') this._blockedBy(raw - res.damage);
        const imp = hit.impact * (hit.splashFrac === undefined ? 1 : hit.splashFrac);
        if (!res.killed && this.state !== 'phase') res.staggered = this._addImpact(imp * z[1]);
        if (zone === 'shield') this._shieldDamage(raw, hit);
      } else if (this.state === 'intro') this.ap = this._apSeen;
    }
    this._apSeen = this.ap;
    super.onHit(hit, res);
    if (!this.alive) return;
    // reactions: the hull rocks, the leaf flinches, the radiator spits
    const imp = hit.impact * (hit.splashFrac === undefined ? 1 : hit.splashFrac);
    if (hit.dir) _d.copy(hit.dir); else if (hit.point) _d.subVectors(this.pos, hit.point); else _d.set(0, 0, 0);
    _d.y = 0;
    if (imp >= 100 && _d.lengthSq() > 1e-6) {
      _d.normalize();
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = Math.min(0.55, imp / 2600);
      this.anim.kick(-(_d.x * c - _d.z * s) * k, (_d.x * s + _d.z * c) * k);
    }
    const FX = this.game.fx;
    if (!hit.point) return;
    if (zone === 'shield') {
      if (this.hitVol.lastPart === 'shield_L') this.anim.joltShield(0, Math.min(1.2, imp / 420)); else this.anim.joltShield(1, Math.min(1.2, imp / 420));
      if (this.deflectT <= 0) { this.deflectT = 0.09; _n.set(Math.sin(this.yaw), 0.25, Math.cos(this.yaw)); FX.spawn('hv_deflect', hit.point, _n, 1); }
    } else if (zone === 'braced' && hit.splashFrac === undefined) {   // the round skips off: sparks fly on past the hull, a dull knock
      if (this.deflectT <= 0) {
        this.deflectT = 0.08;
        if (hit.dir) _n.set(hit.dir.x, 0.55, hit.dir.z).normalize(); else _n.set(0, 1, 0);
        FX.spawn('hv_deflect', hit.point, _n, 0.8);
      }
      if (this.dullT <= 0) { this.dullT = 0.16; this._sound('impact_metal', hit.point, 0.62, 0.7); }
    } else if ((zone === 'radiator' || zone === 'furnace') && this.deflectT <= 0) {
      this.deflectT = 0.07;
      const g = zone === 'radiator' ? -1 : 1;
      _n.set(Math.sin(this.yaw) * g, 0.2, Math.cos(this.yaw) * g);
      FX.spawn('hv_core_hit', hit.point, _n, Math.min(1.6, 0.8 + imp / 1200));
      this.heat = Math.min(1, this.heat + 0.05 + imp / 3000);
    }
  }

  /** Damage the armour ate: after the first thousand, say how to get through (once). */
  _blockedBy(n) {
    const lim = HEAVY_AI.blockedHint;
    if (this.blocked >= lim) return;
    this.blocked += n;
    if (this.blocked >= lim) this.game.hud.callout('ARMOR HOLDS: BREAK THE MANTLET OR BAIT THE RAM', '装甲が弾く：前面盾を壊すか、突進を壁へ誘え', 'warn', 3.2);
  }

  _shieldDamage(raw, hit) {
    if (this.shieldGone) return;
    const before = this.shieldFrac;
    this.shieldHp -= raw;
    if (before > 0.5 && this.shieldFrac <= 0.5) {        // halfway: the leaves are visibly failing
      this.game.fx.spawn('explosion_small', hit.point || this.pos, null, 1);
      this._sound('impact_metal', this.pos, 0.5, 1);
    }
    if (this.shieldHp <= 0) this._breakShield(true);
  }

  /** The mantlet is torn off (its strength is spent) or jettisoned (phase 2). */
  _breakShield(torn) {
    if (this.shieldGone) return;
    this.shieldGone = true; this.shieldHp = 0;
    const g = this.game;
    for (let i = 0; i < 2; i++) {
      this.anim.shields[i].getWorldPosition(_v);
      g.fx.spawn('explosion_small', _v, null, 1.7);
      _v.y -= 1.6; g.fx.spawn('stagger_burst', _v, null, 1.2);
      this.anim.blowShield(i, torn ? 13 : 22, torn ? 11 : 17, this.fxRng);
      this.hitVol.setPart(i ? 'shield_R' : 'shield_L', false);
    }
    this._sound('explosion_large', this.pos, 1.15, 1);
    g.cam.shake(this._near(150) * 0.6);
    this.log.shieldBrokenAt = +this.fightTime.toFixed(2);
    this._event('shield');
    if (torn && this.alive) {
      g.hud.callout('MANTLET DESTROYED', '前面装甲 破壊', 'good', 2.6);
      g.hitstop(0.08);
      if (!this.staggered && this._addImpact(900)) this._selfStagger();
    }
    this._emit('heavy:shield-break', this.phase, torn);
  }
  _selfStagger() { this.onStagger(null); this.game.events.emit('actor:stagger', { target: this, source: this }); }

  onStagger() {
    this._endAttack();
    this.vel.x *= 0.2; this.vel.z *= 0.2;
    this.aimPoint(_v);
    const g = this.game;
    g.fx.spawn('stagger_burst', _v, null, 2.2);
    _v.y = this.pos.y + 0.3; g.fx.spawn('iw_ground_shock', _v, null, 2.6);
    this._sound('stagger', this.pos, 0.7, 1);
    g.hud.callout('TARGET STAGGERED', '敵機 体勢崩壊', 'good');
    g.cam.shake(this._near(120) * 0.35);
    this.log.staggers.push(+this.fightTime.toFixed(2));
    this._event('stagger');
  }

  /** enemies.js: one of our weapons hurt (or would have hurt) the player. */
  onPlayerHit(hit, res) {
    const w = hit.weapon || '', L = this.log;
    const k = w === 'heavy_rotary' ? 'sweep' : w === 'heavy_missile' || w === 'heavy_flak' ? 'swarm' : w === 'heavy_fire' ? 'mortar' : w.indexOf('heavy_') === 0 ? w.slice(6) : null;
    if (!(k in L.hits)) return;
    L.hits[k]++; L.dmg[k] += (res && res.damage) || hit.damage * (hit.splashFrac === undefined ? 1 : hit.splashFrac);
    if (this._connected[k] !== L.attacks[k]) { this._connected[k] = L.attacks[k]; L.connected[k]++; }
  }
  _connected = { sweep: 0, mortar: 0, ram: 0, stomp: 0, swarm: 0 };

  // ---------------------------------------------------------------- small helpers
  _emit(name, phase, torn = false) { this.game.events.emit(name, { enemy: this, phase, torn }); }
  _event(n) { const T = this.log.timeline; if (T.length < 600) T.push([+this.fightTime.toFixed(2), Math.round(this.distanceToTarget()), Math.round(this.ap), n]); }
  _sound(id, pos, pitch = 1, volume = 1) { _sfx.pos = pos; _sfx.pitch = pitch; _sfx.volume = volume; this.game.audio.play(id, _sfx); }
  /** 1 beside the player .. 0 at r metres (camera shake falloff). */
  _near(r) { const p = this.game.player; return p ? Math.max(0, 1 - Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) / r) : 0; }
  _ground(x, z) { return this.game.physics.groundHeight(x, z); }

  /** heavyanim.js: a foot landed. */
  onFootfall(x, y, z, L) {
    if (!this.spawned) return;
    const g = this.game, big = this.phase ? 1.15 : 1;
    _v.set(x, y + 0.2, z);
    g.fx.spawn('dust_kick', _v, null, 1.5 * big);
    if (L.front) { _v.x += Math.sin(this.yaw) * 2; _v.z += Math.cos(this.yaw) * 2; g.fx.spawn('iw_skid', _v, null, 1); }
    if (this._stepSfx !== this.anim.stepSeq) { this._stepSfx = this.anim.stepSeq; this._sound('heavy_stomp', this.pos, 0.95 + (this.anim.stepSeq % 3) * 0.05, 0.55); }
    g.cam.shake(0.16 * big * this._near(95));
  }
  /** heavyanim.js: a mantlet leaf / big shard hit the slab. */
  onShardLand(pos) {
    const g = this.game;
    g.fx.spawn('dust_kick', pos, null, 2.2); g.fx.spawn('iw_skid', pos, null, 2);
    this._sound('heavy_stomp', pos, 1.25, 0.8);
    g.cam.shake(0.25 * this._near(120));
  }

  // ---------------------------------------------------------------- step
  update(dt) {
    super.update(dt);
    const F = this.fx3;
    if (F) F.begin();
    if (this.deflectT > 0) this.deflectT -= dt;
    if (this.dullT > 0) this.dullT -= dt;
    const ox = this.pos.x, oz = this.pos.z, oyaw = this.yaw;
    if (!this.alive) this._deadStep(dt);
    else {
      this._think(dt);
      this._integrate(dt);
      this._pushPlayer(dt);
      this._weapons(dt);
      this._stats(dt);
    }
    this.stepX = this.pos.x - ox; this.stepZ = this.pos.z - oz;
    this.yawRate = dt > 0 ? wrapAngle(this.yaw - oyaw) / dt : 0;
    this.anim.update(dt);
    this._shells(dt); this._waves(dt);
    this._lights(dt);
  }

  _think(dt) {
    const t = this.target, P = HEAVY_AI.phases[this.phase], p = this.p;
    this.wantMove = false; this.turnWant = null; this.turnRate = P.turn;
    p.vents = this.phase ? 1.0 + 0.15 * Math.sin(this.game.time * 5) : 0.3;
    if (this.exposeT > 0) {                              // burst housing: the bank glows and vents
      this.exposeT -= dt; this.heat = 1;
      this.fxE = (this.fxE || 0) - dt;
      if (this.fxE <= 0) { this.fxE = 0.09; this._radSteam(); }
    }
    p.core = Math.min(1.9, 0.9 + this.phase * 0.5 + this.heat); this.heat = Math.max(0, this.heat - dt * 0.5);
    for (const k of ATTACKS) if (this.cd[k] > 0) this.cd[k] -= dt;
    if (this.state === 'intro') { this._introStep(dt); return; }
    if (this.state === 'phase') { this._phaseStep(dt); return; }
    if (this.staggered) {
      // slumped on its struts, leaves hanging open, everything exposed
      Object.assign(p, SLUMP); p.vents = 0.9; p.tracks = false; this.speed = 0;
      return;
    }
    p.crouch = 0; p.pitch = 0; p.roll = 0; p.rear = 0; p.open = 0; p.spin = 0; p.tube = 0.12; p.tracks = false; p.mortarYaw = 0;
    if (this.ap <= this.apMax * HEAVY_AI.phase2At && this.phase === 0 && !this.atk) { this._startPhase2(); return; }
    if (!t) { this._endAttack(); return; }
    const dist = this.distanceToTarget(), err = wrapAngle(this.yawToTarget() - this.yaw);
    this.losCached(dt, 0.25);
    this._noLos = this.los ? 0 : this._noLos + dt;
    this.behindT = Math.abs(err) > HEAVY_AI.turnBehind ? this.behindT + dt : Math.max(0, this.behindT - dt * 2);
    p.headYaw = Math.max(-1.2, Math.min(1.2, err)); p.headPitch = Math.max(-0.25, Math.min(0.2, Math.atan2(this.pos.y + 9 - t.pos.y - 5, Math.max(12, dist))));
    this._idleGuns(dt, err);
    this._battery(dt);
    if (this.atk) { this.atkT += dt; this._runAttack(dt, dist); return; }
    this._locomotion(dt, dist, err, P);
    this.gapT -= dt;
    if (this.gapT <= 0) this._pick(dist, err);
  }

  // ---------------------------------------------------------------- locomotion
  _locomotion(dt, dist, err, P) {
    const t = this.target;
    this.turnWant = this.yawToTarget();
    if (this.behindT > 1.5) this.turnRate = P.turn * 1.35;
    // stay in the band: close in when far or blind, crab sideways inside it, give ground slowly when crowded
    const to = this.yawToTarget();
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = this.rng.range(4, 8); this.strafe = -this.strafe; }
    let a, k = 1;
    if (dist > P.range[1] || this._noLos > 1.2) a = to;
    else if (dist < P.range[0]) { a = to + Math.PI; k = 0.55; }
    else { a = to + this.strafe * 1.35; k = 0.7; }
    this._steer(dt, a, P.walk * k);
    // legs only: cannot walk sideways as fast as forward
    if (t && Math.abs(err) > 1.2) this.speed *= 0.6;
  }

  /** Walk toward heading `a`, bending around obstacles (five-metre whiskers at two heights). */
  _steer(dt, a, speed) {
    this.wantMove = true;
    if (this.detourT > 0) this.detourT -= dt;
    this.navT -= dt;
    if (this.navT <= 0 && this.detourT <= 0) {
      this.navT = 0.3;
      let best = 0, bs = -Infinity;
      for (let i = 0; i < DETOURS.length; i++) {
        const o = DETOURS[i], free = this._freeRun(a + o, 34);
        // clearance is worth a lot up to 22 m, then only the heading counts; keep a detour once begun
        const s = Math.min(free, 22) * 1.5 - Math.abs(o) * 7 - Math.abs(wrapAngle(o - this.navA)) * 2.5;
        if (s > bs) { bs = s; best = o; }
        if (i === 0 && free >= 34) break;
      }
      this.navA = best;
      this.navYaw = a + best;
      if (this._freeRun(this.navYaw, 34) < 6) this.strafe = -this.strafe;
    }
    const h = this.navYaw === undefined ? a : this.navYaw;
    this.moveDir.set(Math.sin(h), 0, Math.cos(h));
    this.speed = speed;
  }
  /** Free distance along a heading for the whole width of the hull. */
  _freeRun(a, max) {
    const s = Math.sin(a), c = Math.cos(a), ph = this.game.physics, B = ph.bounds;
    let free = max;
    _d.set(s, 0, c);
    for (let i = -1; i <= 1; i++) {
      for (let j = 0; j < 2; j++) {
        _v.set(this.pos.x + c * i * 5.8, this.pos.y + (j ? 8 : 2.6), this.pos.z - s * i * 5.8);
        if (ph.raycast(_v, _d, free + 6, _hit) && !_hit.ground) free = Math.min(free, Math.max(0, _hit.dist - 6));
      }
    }
    // the arena edge counts as a wall
    const ex = s > 0 ? (B.maxX - 14 - this.pos.x) / s : s < 0 ? (B.minX + 14 - this.pos.x) / s : max;
    const ez = c > 0 ? (B.maxZ - 14 - this.pos.z) / c : c < 0 ? (B.minZ + 14 - this.pos.z) / c : max;
    return Math.max(0, Math.min(free, ex, ez));
  }

  _integrate(dt) {
    const v = this.vel, ph = this.game.physics, ram = this.atk === 'ram' && (this.atkStage === 'charge' || this.atkStage === 'skid');
    if (!ram) {
      const sp = this.wantMove ? this.speed : 0, k = 1 - Math.exp(-dt / 0.45);
      v.x += (this.moveDir.x * sp - v.x) * k; v.z += (this.moveDir.z * sp - v.z) * k;
    }
    if (this.turnWant !== null && this.turnWant !== undefined) {
      const e = wrapAngle(this.turnWant - this.yaw), m = this.turnRate * dt;
      // eased start / stop: a hull this heavy does not snap round
      this._turnV = (this._turnV || 0) + ((Math.max(-1, Math.min(1, e * 3)) * this.turnRate) - (this._turnV || 0)) * Math.min(1, dt * 5);
      this.yaw = wrapAngle(this.yaw + Math.max(-m, Math.min(m, this._turnV * dt)));
    } else this._turnV = (this._turnV || 0) * Math.exp(-dt * 6);
    v.y -= GRAVITY * dt;
    this.pos.addScaledVector(v, dt);
    const vx = v.x, vz = v.z;
    ph.resolveCapsule(this.pos, this.radius, 12, v, this.contact);
    this._wallHit = this.contact.wall && (vx * this.contact.wallNormal.x + vz * this.contact.wallNormal.z) < -8;
    if (this.contact.grounded && v.y < 0) v.y = 0;
    const gy = this._ground(this.pos.x, this.pos.z);
    if (this.pos.y < gy) { this.pos.y = gy; if (v.y < 0) v.y = 0; }
    const B = ph.bounds, m = 10;
    this.pos.x = Math.max(B.minX + m, Math.min(B.maxX - m, this.pos.x)); this.pos.z = Math.max(B.minZ + m, Math.min(B.maxZ - m, this.pos.z));
    // stuck watchdog: it wanted to walk and did not get anywhere -> commit to the clearest heading
    this.stuckT += this.wantMove ? dt : -dt * 2;
    if (this.stuckT <= 0) { this.stuckT = 0; this.stuckPos.copy(this.pos); }
    const S = HEAVY_AI.stuck;
    if (this.stuckT >= S.every) {
      const moved = Math.hypot(this.pos.x - this.stuckPos.x, this.pos.z - this.stuckPos.z);
      if (moved < S.min) {
        this.log.stucks++;
        let best = 0, ba = this.yaw;
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, f = this._freeRun(a, 40); if (f > best) { best = f; ba = a; } }
        this.navYaw = ba; this.navA = 0; this.detourT = S.detour; this.strafe = -this.strafe;
      }
      this.stuckT = 0.001; this.stuckPos.copy(this.pos);
    }
  }

  /** The hull is solid for the player: a firm shove out of its cylinder (never a teleport). */
  _pushPlayer(dt) {
    const p = this.game.player, A = HEAVY_AI;
    if (!p || !p.motor || p.pos.y - this.pos.y > A.hullTop) return;
    const m = p.motor, dx = m.pos.x - this.pos.x, dz = m.pos.z - this.pos.z, d = Math.hypot(dx, dz), R = A.hullR + 2.2;
    if (d >= R) return;
    const nx = d > 0.05 ? dx / d : Math.cos(this.yaw), nz = d > 0.05 ? dz / d : -Math.sin(this.yaw);
    const vn = m.vel.x * nx + m.vel.z * nz;
    if (vn < 0) { m.vel.x -= nx * vn; m.vel.z -= nz * vn; }
    const s = Math.min(R - d, (18 + Math.hypot(this.vel.x, this.vel.z)) * dt);
    m.pos.x += nx * s; m.pos.z += nz * s;
  }

  _stats(dt) {
    const L = this.log, T = this.tele;
    if (T) { T.time++; const k = this.staggered ? 'stagger' : this.atk || this.state; T.stateSteps[k] = (T.stateSteps[k] || 0) + 1; }
    if (this.state === 'intro') return;
    const sp = Math.hypot(this.pos.x - this.prevPos.x, this.pos.z - this.prevPos.z);
    L.walked += sp; L.steps++; const d = this.distanceToTarget(); if (d < Infinity) L.distSum += d;
    // longest spell without moving, turning, attacking or being staggered
    this.stillT = sp < 0.004 && !this.atk && !this.staggered && this.state === 'fight' && Math.abs(this.yawRate) < 0.02 ? this.stillT + dt : 0;
    if (this.stillT > L.maxStill) L.maxStill = +this.stillT.toFixed(2);
    L.time = +this.fightTime.toFixed(2);
  }

  // ---------------------------------------------------------------- intro / phase change
  _introStep(dt) {
    // dark and squatting; the lamps strike one after the other, the furnace lights, it stands up and roars
    const t = this.stateT, p = this.p, g = this.game;
    this.turnWant = this.target ? this.yawToTarget() : null; this.turnRate = 0.25;
    this.anim.lampK = t < 0.7 ? 0 : t < 0.95 ? (Math.floor(t * 40) % 3 ? 0.15 : 1) : 1;
    p.vents = t < 0.6 ? 0.02 : 1.3; p.core = t < 0.6 ? 0.1 : 0.9;
    p.crouch = t < 1.1 ? 2.1 : -0.15; p.tube = t < 1.6 ? 0.55 : 0.12; p.headPitch = t < 1.1 ? 0.12 : 0;
    p.open = t > 1.5 && t < 2.5 ? 0.75 : 0;
    if (this.stage === 0 && t > 0.7) { this.stage = 1; this._steam(3); this._sound('alarm', this.pos, 0.55, 0.8); }
    if (this.stage === 1 && t > 1.25) { this.stage = 2; this._steam(4); g.cam.shake(0.3 * this._near(200)); }
    if (this.stage === 2 && t > 2.75) {                  // the leaves slam shut
      this.stage = 3; p.crouch = 0.5;
      this.anim.kick(0, 0.6, -4);
      _v.set(this.pos.x + Math.sin(this.yaw) * 9, this.pos.y + 0.3, this.pos.z + Math.cos(this.yaw) * 9);
      g.fx.spawn('dust_kick', _v, null, 3.4); g.fx.spawn('iw_skid', _v, null, 2);
      this._sound('heavy_stomp', this.pos, 0.8, 1); g.cam.shake(0.55 * this._near(220));
    }
    if (t >= HEAVY_AI.intro) {
      this.invulnerable = false; this._apSeen = this.ap; p.crouch = 0; this.stage = 0;
      this.log.engagedAt = this.game.time;
      this.setState('fight'); this._event('engage');
    }
  }

  _startPhase2() {
    this.phase = 1; this.setState('phase'); this.stage = 0;
    this._endAttack();
    this.acs.reset();
    this.log.phase2At = +this.fightTime.toFixed(2);
    this._event('phase2');
  }
  _phaseStep(dt) {
    const t = this.stateT, p = this.p, g = this.game;
    this.speed = 0;
    p.crouch = t < 0.75 ? 1.1 : -0.2; p.vents = 0.4 + 2.2 * Math.min(1, t / 0.7); p.core = 0.6 + 1.4 * Math.min(1, t / 0.7);
    p.pitch = t < 0.75 ? 0.05 : -0.06;
    p.open = this.shieldGone ? 0 : t < 0.75 ? 0 : 0.3; p.tube = 0.12; p.tracks = false; p.rear = 0;
    if (this.stage === 0) { this.stage = 1; this._sound('alarm', this.pos, 0.6, 1); this._steam(4); }
    if (this.stage === 1 && t > 0.8) {
      this.stage = 2;
      if (!this.shieldGone) this._breakShield(false);
      else { this.aimPoint(_v); g.fx.spawn('stagger_burst', _v, null, 1.6); }
      _v.set(this.pos.x, this.pos.y + 0.3, this.pos.z); g.fx.spawn('hv_slam', _v, null, 0.9);
      this._steam(6); this._sound('heavy_ram', this.pos, 0.8, 1);
      g.cam.shake(0.6 * this._near(160));
      g.hud.callout('BULWARK: ARMOR JETTISONED', 'バルワーク：装甲投棄、炉心過負荷', 'warn', 2.8);
      this._emit('heavy:phase', 2);
    }
    if (t >= HEAVY_AI.phaseT) { this.setState('fight'); this.gapT = 0.3; this.stage = 0; this.cd.swarm = 2.5; this.cd.sweep = Math.max(this.cd.sweep, 2.5); this.cd.ram = 0; this.cd.mortar = Math.max(this.cd.mortar, 4); }
  }
  /** Relief valves: steam out of both flanks. */
  _steam(n) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    for (let i = 0; i < n; i++) for (let k = -1; k <= 1; k += 2) {
      const along = -2 + this.fxRng.sym(2.5);
      _v.set(this.pos.x + c * k * 5.2 + s * along, this.pos.y + this.fxRng.range(4.8, 8.6), this.pos.z - s * k * 5.2 + c * along);
      _d.set(c * k, 0.35, -s * k).normalize();
      this.game.fx.spawn('iw_vent', _v, _d, 0.8);
    }
  }

  // ---------------------------------------------------------------- attack selection
  _pick(dist, err) {
    const P = HEAVY_AI.phases[this.phase], A = HEAVY_AI, aErr = Math.abs(err), R = this.rng;
    const w = this._w || (this._w = {});
    let sum = 0;
    for (const k of ATTACKS) {
      let v = this.cd[k] > 0 ? 0 : P.w[k];
      if (k === 'stomp') { if (dist > A.stomp.range) v = 0; }
      else if (k === 'sweep') { if (dist > A.sweep.range || !this.los || aErr > 0.55 || dist < 14) v = 0; }
      else if (k === 'ram') { if (dist < A.ram.min || dist > A.ram.max || !this.los || aErr > 0.5) v = 0; else if (v > 0) { const free = this._freeRun(this.yawToTarget(), dist); if (free < 20) v = 0; else if (free < dist - 14) v *= 0.7; } }   // a prop in the lane does not stop it: that is the crash the player can bait
      else if (k === 'mortar') { if (dist < A.mortar.min) v = 0; else if (this._noLos > 1) v *= 3; }
      else if (k === 'swarm') { if (dist < 18) v = 0; else if (this._high() && this.cd.swarm <= 0) v = A.flak.weight; }
      if (k === this.lastAtk) v *= 0.35;
      v *= 1 + Math.min(3, (this.fightTime - (this.usedAt[k] || 0)) / 7);   // what he has not seen for a while comes next
      w[k] = v; sum += v;
    }
    if (sum <= 0) { this.gapT = 0.15; return; }
    let r = R.range(0, sum);
    for (const k of ATTACKS) { if (w[k] <= 0) continue; r -= w[k]; if (r <= 0) { this._start(k); return; } }
  }
  /** The player hangs well above the slab. */
  _high() { const t = this.target; return !!t && t.pos.y - this.pos.y > HEAVY_AI.flak.high; }
  _start(k) {
    this.usedAt[k] = this.fightTime;
    this.atk = k; this.lastAtk = k; this.atkStage = 'tell'; this.atkT = 0; this.atkN = 0;
    this.log.attacks[k]++;
    const T = this.tele; if (T) { T.tells++; T.bursts++; }
    this._event(k);
    playTell(this.game, 'heavy_' + k, this.pos);
    if (k === 'sweep') { this.sweepN = 0; this._sweepSetup(); }
    if (k === 'ram') { this.again = false; this.ramYaw = this.yawToTarget(); this.laneK = 0; this._steam(2); }
    if (k === 'swarm') { this.loadout.reset(); this.salvo = this._high() ? 'RB' : 'LB'; }
    this._flare();
  }
  /** Sensor flare: "something is coming" (size-capped, on the red bar). */
  _flare() {
    this.nodes.head.getWorldPosition(_v); _v.y += 0.6; _v.x += Math.sin(this.yaw + this.anim.s.headYaw) * 2.4; _v.z += Math.cos(this.yaw + this.anim.s.headYaw) * 2.4;
    _o.scale = 1.5; _o.vel = this.vel;
    this.game.fx.spawn('iw_eye_flare', _v, null, _o);
  }
  _endAttack(gap = true) {
    if (this.atk) {
      const P = HEAVY_AI.phases[this.phase];
      this.cd[this.atk] = P.cd[this.atk];
      if (gap) this.gapT = this.rng.range(P.gap[0], P.gap[1]);
    }
    if (!gap) this.under = 0;
    this.atk = null; this.atkStage = ''; this.atkT = 0;
    this.p.tracks = false; this.p.rear = 0;
    this._hideSights();
  }
  _stageTo(s) { this.atkStage = s; this.atkT = 0; }

  _runAttack(dt, dist) {
    const ph = this.phase, tell = HEAVY_AI.tell[this.atk][ph], p = this.p, P = HEAVY_AI.phases[ph];
    this.speed = 0;
    if (this.atk === 'mortar' || this.atk === 'swarm') {   // these two are fired on the walk: it keeps closing in
      if (dist > P.range[0]) this._steer(dt, this.yawToTarget() + this.strafe * (dist > P.range[1] ? 0.2 : 1.1), P.walk * 0.6);
    }
    if (this.atkStage === 'tell' && this.atkT >= tell) this.log.tellLead[this.atk] = +this.atkT.toFixed(2);
    switch (this.atk) {
      case 'sweep': this._sweep(dt, tell, dist); return;
      case 'mortar': this._mortar(dt, tell); return;
      case 'ram': this._ram(dt, tell, dist); return;
      case 'stomp': this._stomp(dt, tell); return;
      case 'swarm': {
        this.turnWant = this.yawToTarget(); this.turnRate = P.turn * 0.7;
        p.crouch = 0.5; p.vents = 1.8;
        if (this.atkStage === 'tell') {
          if (this.atkT % 0.18 < dt) { this.getMuzzle(this.atkN++ & 1 ? 'S1' : 'LB', _v, _d); _o.scale = 1.6; _o.vel = this.vel; this.game.fx.spawn('iw_glint', _v, _d, _o); }
          if (this.atkT >= tell) this._stageTo('fire');
        } else if (this.atkStage === 'fire') {
          this._trig[this.salvo] = this.atkT < 0.05;
          if (this.atkT > 0.1 && !this.loadout.slots[this.salvo].busy) this._stageTo('recover');
        } else if (this.atkT >= HEAVY_AI.swarm.recover) this._endAttack();
        return;
      }
      default: this._endAttack();
    }
  }

  // ---- rotary sweep
  _sweepSetup() {
    const t = this.target;
    // cross the player's path: the curtain starts on the side he is moving toward
    let side = this.rng.chance(0.5) ? 1 : -1;
    if (t) {
      const b = this.yawToTarget(), lat = this.trackVel.x * Math.cos(b) - this.trackVel.z * Math.sin(b);
      if (Math.abs(lat) > 8) side = lat > 0 ? 1 : -1;
      this.sweepB = b; t.aimPoint(this.gunAim);
    }
    this.sweepDir = -side; this.sweepA = side * HEAVY_AI.sweep.arc;
  }
  _sweep(dt, tell, dist) {
    const W = HEAVY_AI.sweep, p = this.p, t = this.target, ph = this.phase, T = W.time[ph];
    this.turnRate = 0.3; this.turnWant = this.sweepB;
    p.open = 1; p.vents = this.shieldGone ? 1.4 : 2.0; p.crouch = 0.35; p.spin = 1;
    // the curtain's centre follows the player's bearing, far slower than he can boost
    const e = wrapAngle(this.yawToTarget() - this.sweepB), m = W.track * (this.atkStage === 'tell' ? 3 : 1) * dt;
    this.sweepB = wrapAngle(this.sweepB + Math.max(-m, Math.min(m, e)));
    this.gunAim.y += (t.pos.y + 5 - this.gunAim.y) * (1 - Math.exp(-dt / (this.sweepN ? 0.18 : 0.7)));
    if (this.atkStage === 'tell') { if (this.atkT >= tell) { this._stageTo('fire'); this._volley(W.under[ph]); } }
    else if (this.atkStage === 'fire') {
      const u = Math.min(1, this.atkT / T);
      this.sweepA = -this.sweepDir * W.arc * (1 - 2 * u);
      if (u >= 1) {
        if (this.sweepN === 0) { this.sweepN = 1; this.sweepDir = -this.sweepDir; this.sweepA = -this.sweepDir * W.arc; this._stageTo('turn'); } else this._stageTo('close');
      }
    } else if (this.atkStage === 'turn') { if (this.atkT > 0.3) this._stageTo('fire'); }
    else {                                    // guns run down with the leaves still open
      p.spin = 0; this._hideSights();
      if (this.atkT >= W.close) { this._endAttack(); return; }
    }
    // aim point on the curtain, at the player's range
    const a = this.sweepB + this.sweepA, r = Math.max(20, Math.min(W.range, dist));
    this.gunAim.x = this.pos.x + Math.sin(a) * r; this.gunAim.z = this.pos.z + Math.cos(a) * r;
    for (let i = 0; i < 2; i++) this._aimGun(i, this.gunAim, dt, 0.06);
    if (this.atkStage !== 'close') this._sightLines(dt, this.atkStage === 'tell' ? 1 : 0.55);
    if (this.atkStage === 'fire') this._fireGuns(dt);
    if (this.isOpen && !this.shieldGone) this._furnaceBreath(dt);
  }
  /** Swing gun i toward a world point (body frame, limited arc). */
  _aimGun(i, pt, dt, tau) {
    const g = this.p, sx = i ? -6 : 6, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const px = this.pos.x + sx * c + 2.5 * s, pz = this.pos.z - sx * s + 2.5 * c, py = this.pos.y + 9.25;
    const dx = pt.x - px, dz = pt.z - pz, dy = pt.y - py;
    const yaw = Math.max(-0.95, Math.min(0.95, wrapAngle(Math.atan2(dx, dz) - this.yaw)));
    const pitch = Math.max(-0.7, Math.min(0.55, -Math.atan2(dy, Math.hypot(dx, dz))));
    const k = 1 - Math.exp(-dt / tau);
    g.gunYaw[i] += (yaw - g.gunYaw[i]) * k; g.gunPitch[i] += (pitch - g.gunPitch[i]) * k;
  }
  _idleGuns(dt, err) {
    if (this.atk === 'sweep') return;
    for (let i = 0; i < 2; i++) {
      const y = this.atk === 'ram' ? 0 : Math.max(-0.6, Math.min(0.6, err)) * 0.8, k = 1 - Math.exp(-dt / 0.4);
      this.p.gunYaw[i] += (y - this.p.gunYaw[i]) * k; this.p.gunPitch[i] += (0.05 - this.p.gunPitch[i]) * k;
    }
  }
  _fireGuns(dt) {
    const W = HEAVY_AI.sweep, D = WEAPONS.heavy_rotary, g = this.game;
    this.gunT -= dt;
    while (this.gunT <= 0) {
      this.gunT += 1 / (W.rps * 2);
      const i = this.gunN++ & 1;
      this.getMuzzle(i ? 'G1' : 'G0', _v, _d);
      const sp = D.spread * Math.PI / 180;
      _d.x += this.rng.sym(sp); _d.y += this.rng.sym(sp); _d.z += this.rng.sym(sp); _d.normalize();
      g.projectiles.spawn(D, this, _v, _d, null);
      _o.scale = D.muzzleScale; _o.vel = this.vel;
      if (this.gunN % 4 < 2) g.fx.spawn(D.muzzleFx, _v, _d, _o);
      this.anim.gunKick[i] = 1;
      const T = this.tele; if (T) T.shots++;
    }
    this.rotT -= dt;
    if (this.rotT <= 0) { this.rotT = 0.15; this.getMuzzle('G' + (this.gunN & 1), _v, null); this._sound('heavy_rotary', _v, 1, 0.9); }
  }
  _sightLines(dt, k) {
    const E = this.game.enemies;
    if (!E || !E.sights) return;
    this.sightK2 += (k - this.sightK2) * Math.min(1, dt * 8);
    for (let i = 0; i < 2; i++) {
      if (this.gunSights[i] < 0) continue;
      this.getMuzzle(i ? 'G1' : 'G0', _v, _d);
      let r = 190;
      if (this.game.physics.raycast(_v, _d, r, _hit)) r = _hit.dist;
      _w.copy(_v).addScaledVector(_d, r);
      E.sights.set(this.gunSights[i], _v, _w, this.sightK2, 0.11, SIGHT_COL, 1.7);
    }
  }
  _hideSights() {
    this.sightK2 = 0;
    const E = this.game.enemies;
    if (E && E.sights) for (let i = 0; i < 2; i++) E.sights.hide(this.gunSights[i]);
  }
  _furnaceBreath(dt) {
    this.fxT -= dt;
    if (this.fxT > 0) return;
    this.fxT = 0.05;
    _d.set(Math.sin(this.yaw), 0.35, Math.cos(this.yaw)).normalize();
    _v.set(this.pos.x + Math.sin(this.yaw) * 6, this.pos.y + this.fxRng.range(6, 8), this.pos.z + Math.cos(this.yaw) * 6);
    this.game.fx.spawn('hv_furnace', _v, _d, 1);
  }

  // ---- siege mortar
  _mortar(dt, tell) {
    const M = HEAVY_AI.mortar, p = this.p, ph = this.phase, t = this.target, P = HEAVY_AI.phases[ph];
    this.turnWant = this.yawToTarget(); this.turnRate = P.turn * 0.75;
    p.mortarYaw = Math.max(-0.5, Math.min(0.5, wrapAngle(this.yawToTarget() - this.yaw)));
    p.tube = -0.18; p.crouch = 0.75; p.pitch = -0.02;
    if (this.atkStage === 'tell') {
      if (this.atkT % 0.24 < dt) { this.getMuzzle(this.atkN++ & 1 ? 'M1' : 'M0', _v, _d); _o.scale = 2.2; _o.vel = this.vel; this.game.fx.spawn('iw_glint', _v, _d, _o); }
      if (this.atkT >= tell) { this.atkN = 0; this._stageTo('fire'); }
      return;
    }
    if (this.atkStage === 'fire') {
      if (this.atkT >= this.atkN * M.every[ph]) {
        this._lob(this.atkN);
        if (++this.atkN >= M.shells[ph]) this._stageTo('recover');
      }
    } else if (this.atkT > 0.8) this._endAttack();
  }
  /** Queue `n` rounds that fall while something else is going on (the rings on the slab are the warning). */
  _volley(n) {
    if (this.cd.mortar > 0 || !(n > 0)) return;
    this.under = n; this.underT = 0.15; this.volN = 0;
    this.cd.mortar = HEAVY_AI.phases[this.phase].cd.mortar * 0.6;
    this.log.attacks.mortar++; this._event('volley');
    playTell(this.game, 'heavy_mortar', this.pos);
  }
  _battery(dt) {
    if (this.under <= 0) return;
    this.underT -= dt;
    if (this.underT > 0) return;
    this.underT = HEAVY_AI.mortar.every[0] * 1.5; this.under--;
    this._lob(this.volN++);
  }
  /**
   * One mortar round. Where: a pattern along his predicted path. The leading rounds land where a steady
   * strafe will be, the short ones behind him; turning or stopping short beats the first, keeping on beats the second.
   */
  _lob(n) {
    const M = HEAVY_AI.mortar, g = this.game, t = this.target, i = n & 1;
    this.getMuzzle(i ? 'M1' : 'M0', _v, _d);
    g.fx.spawn('hv_mortar_blast', _v, _d, 1);
    this._sound('mortar_launch', _v, 1, 1);
    this.anim.recoil[i] = 1; this.anim.kick(i ? 0.12 : -0.12, -0.25, -2.4);
    const T = this.tele; if (T) T.shots++;
    let s = null;
    for (let k = 0; k < SHELLS; k++) if (!this.shells[k].on) { s = this.shells[k]; break; }
    if (!s || !t) return;
    const lead = M.flight * M.lead[n % M.lead.length], v = Math.hypot(this.trackVel.x, this.trackVel.z), cap = v * lead > M.leadMax ? M.leadMax / (v * lead) : 1;
    const a = this.rng.range(0, Math.PI * 2), r = Math.sqrt(this.rng.range(0.05, 1)) * M.spread * (n === 0 ? 0.15 : n < 3 ? 0.35 : 1), B = g.physics.bounds;
    s.x = Math.max(B.minX + 4, Math.min(B.maxX - 4, t.pos.x + this.trackVel.x * lead * cap + Math.sin(a) * r));
    s.z = Math.max(B.minZ + 4, Math.min(B.maxZ - 4, t.pos.z + this.trackVel.z * lead * cap + Math.cos(a) * r));
    s.on = true; s.y = this._ground(s.x, s.z); s.t = 0; s.r = M.radius; s.fx = 0;
  }
  _shells(dt) {
    const M = HEAVY_AI.mortar, F = this.fx3, g = this.game;
    for (let i = 0; i < SHELLS; i++) {
      const s = this.shells[i];
      if (!s.on) continue;
      s.t += dt;
      const k = Math.min(1, s.t / M.flight), left = M.flight - s.t;
      if (F) F.mark(MARK.shell, s.x, s.y, s.z, s.r, s.r, 0, k, Math.min(1, s.t * 6));
      if (left < 0.55) {                                  // the round itself, coming down
        _v.set(s.x - 10 * left, s.y + 250 * left, s.z);
        g.fx.spawn('shell_trail', _v, _up, 1.8);
      }
      if (s.t >= M.flight) {
        s.on = false;
        _v.set(s.x, s.y + 1.2, s.z);
        g.fx.spawn('explosion_large', _v, null, 0.8);
        this._sound('explosion_large', _v, 1.05, 0.9);
        _splash.damage = M.damage; _splash.impact = M.impact; _splash.source = this; _splash.weapon = 'heavy_mortar';
        dealSplash(g, _v, M.radius, _splash, TEAM_ENEMY, null);
        if (s.y < 1 && g.hazards && g.hazards.fire) g.hazards.fire(s.x, s.z, M.burn, this);
      }
    }
  }

  // ---- ram
  _ram(dt, tell, dist) {
    const R = HEAVY_AI.ram, p = this.p, ph = this.phase, F = this.fx3, g = this.game, t = this.target;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), BH = HEAVY_AI.backhand;
    if (this.again) tell = BH.tell;
    if (this.atkStage === 'tell') {
      // lower the mantlet, claws up, rev on the spot; heading locks for the last 0.3 s
      p.crouch = 0.95; p.pitch = 0.075; p.vents = 0.4 + 2 * this.atkT / tell; p.tracks = this.atkT > 0.25;
      this.turnRate = this.again ? BH.turn : 1.5;
      if (this.atkT < tell - (this.again ? BH.lock : 0.3)) this.ramYaw = this._ramHeading(dist, R);
      this.turnWant = this.ramYaw;
      this.laneLen = Math.min(150, dist + R.over + 10);
      this.fxT -= dt;
      if (this.fxT <= 0 && this.atkT > 0.3) { this.fxT = 0.07; this._trackDust(1, true); }
      this.anim.kick(Math.sin(this.atkT * 70) * 0.02, 0);
      if (this.atkT >= tell) {
        this._stageTo('charge'); this.ramDone = false; this.ramLeft = Math.min(150, dist + R.over);
        this.ramDir.set(s, 0, c);
        this._sound('heavy_ram', this.pos, 1, 1); g.cam.shake(0.3 * this._near(140));
      }
    } else if (this.atkStage === 'charge') {
      p.crouch = 0.8; p.pitch = 0.05; p.tracks = true; p.vents = 2.4;
      const sp = Math.min(R.speed[ph], Math.hypot(this.vel.x, this.vel.z) + R.accel * dt);
      if (t && this._bearing(t.pos) > 0.5 && dist > 14) { const e = wrapAngle(this.yawToTarget() - this.yaw), m = R.steer * dt; this.yaw = wrapAngle(this.yaw + Math.max(-m, Math.min(m, e))); }
      this.turnWant = null;
      this.vel.x = Math.sin(this.yaw) * sp; this.vel.z = Math.cos(this.yaw) * sp;
      this.ramLeft -= sp * dt;
      this.fxT -= dt;
      if (this.fxT <= 0) { this.fxT = 0.05; this._trackDust(1.4, true); g.cam.shake(0.1 * this._near(90)); }
      this._ramHit();
      if (this._wallHit) { this._crash(); return; }
      if (this.ramLeft <= 0 || this.atkT > 4) { this._stageTo('skid'); this.skidYaw = this.rng.chance(0.5) ? 1 : -1; this._sound('heavy_ram', this.pos, 0.75, 0.8); }
    } else if (this.atkStage === 'skid') {
      // brakes locked: the tail steps out, sparks off the claws
      p.tracks = true; p.crouch = 1.0; p.pitch = 0.1; p.roll = this.skidYaw * 0.05; p.vents = 1.4;
      const v = Math.hypot(this.vel.x, this.vel.z), n = Math.max(0, v - R.brake * dt), k = v > 1e-3 ? n / v : 0;
      this.vel.x *= k; this.vel.z *= k;
      this.turnWant = null; this.yaw = wrapAngle(this.yaw + this.skidYaw * 0.7 * (v / R.speed[ph]) * dt);
      this.fxT -= dt;
      if (this.fxT <= 0) { this.fxT = 0.04; this._trackDust(1.6, true); }
      if (v > 14) this._ramHit();
      if (n < 1) {
        const back = ph === 1 && !this.again && !this.ramDone && dist > BH.min && dist < BH.max && this.los && (!this.log.backhands || this.rng.chance(BH.chance));
        this._stageTo(back ? 'tell' : 'spent');
        if (back) { this.log.backhands = (this.log.backhands || 0) + 1; this.again = true; this.laneK = 0; this.ramYaw = this.yawToTarget(); this._event('backhand'); playTell(g, 'heavy_ram', this.pos); this._flare(); this._steam(2); }
      }
    } else {                                              // spent: back to the player, venting
      p.crouch = 0.9; p.vents = 0.8; p.core = 1.7; p.pitch = 0.04;
      this.fxT -= dt;
      if (this.fxT <= 0) { this.fxT = 0.12; this._radSteam(); }
      if (this.atkT >= R.recover[ph]) { this._endAttack(); return; }
    }
    // lane marker: painted while it revs, fading once it runs
    this.laneK = this.atkStage === 'tell' ? Math.min(1, this.laneK + dt * 1.6) : Math.max(0, this.laneK - dt * 1.8);
    if (F && this.laneK > 0 && (this.atkStage === 'tell' || this.atkStage === 'charge')) {
      if (this.atkStage === 'tell') { this.laneX = this.pos.x + s * (this.laneLen * 0.5 + 9); this.laneZ = this.pos.z + c * (this.laneLen * 0.5 + 9); this.laneYaw = this.yaw; }
      F.mark(MARK.lane, this.laneX, this._ground(this.laneX, this.laneZ), this.laneZ, R.half, this.laneLen * 0.5, this.laneYaw, this.atkStage === 'tell' ? this.atkT / tell : 1, this.laneK * 0.42, this.laneLen / (R.half * 2));
    }
  }
  /** Heading of the charge: part of the way toward where a steady strafe will be when the hull arrives. */
  _ramHeading(dist, R) {
    const t = this.target; if (!t) return this.yaw;
    const k = R.lead * Math.min(1.6, dist / R.speed[this.phase]);
    return Math.atan2(t.pos.x + this.trackVel.x * k - this.pos.x, t.pos.z + this.trackVel.z * k - this.pos.z);
  }
  _ramHit() {
    const p = this.target, R = HEAVY_AI.ram;
    if (!p || this.ramDone) return;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c, dy = p.pos.y - this.pos.y;
    if (Math.abs(lx) > R.half || lz < -4 || lz > R.front || dy > R.top) return;
    this.ramDone = true;
    this._strike(p, 'heavy_ram', R.damage, R.impact, this.pos);
    const side = lx >= 0 ? 1 : -1;
    if (p.motor && p.motor.push) { _w.set(s * R.push + c * side * 26, 15, c * R.push - s * side * 26); p.motor.push(_w); }
    p.aimPoint(_v); this.game.fx.spawn('explosion_small', _v, null, 1.3); this.game.fx.spawn('stagger_burst', _v, null, 1);
    this.game.cam.shake(0.9);
  }
  _strike(p, weapon, damage, impact, from) {
    p.aimPoint(_dmg.point); _dmg.dir.subVectors(p.pos, from).setY(0).normalize();
    _dmg.damage = damage; _dmg.impact = impact; _dmg.source = this; _dmg.weapon = weapon; _dmg.splashFrac = undefined; _dmg.direct = true;
    dealDamage(this.game, p, _dmg);
  }
  /** Ran into something solid: the best thing that can happen to the player. */
  _crash() {
    const g = this.game;
    this.log.crashes++; this._event('crash');
    this.vel.x *= -0.12; this.vel.z *= -0.12;
    _v.set(this.pos.x + Math.sin(this.yaw) * 8, this.pos.y + 4, this.pos.z + Math.cos(this.yaw) * 8);
    g.fx.spawn('hv_slam', _v, null, 1); g.fx.spawn('explosion_small', _v, null, 1.6);
    this._sound('heavy_ram', this.pos, 0.6, 1); this._sound('explosion_large', _v, 1.3, 0.7);
    g.cam.shake(0.7 * this._near(170));
    this.anim.kick(0, -0.9, -3);
    this.exposeT = HEAVY_AI.exposed.time;
    g.hud.callout('RADIATOR EXPOSED: HIT ITS BACK', '放熱器露出：背面を狙え', 'good', 2.8);
    if (!this.shieldGone) { this.shieldHp -= HEAVY_AI.exposed.shield; if (this.shieldHp <= 0) this._breakShield(true); if (this.staggered) return; }
    if (this._addImpact(HEAVY_AI.ram.crash)) { this._selfStagger(); return; }
    this._stageTo('spent'); this.atkT = -0.6;
  }
  _trackDust(k, sparks) {
    const g = this.game;
    for (let i = 0; i < 4; i++) {
      const L = this.anim.legs[i];
      if ((this.game.frame + i) % 2) continue;
      _v.set(L.x, L.y + 0.25, L.z);
      g.fx.spawn('dust_kick', _v, null, 0.7 * k);
      if (sparks) g.fx.spawn('iw_skid', _v, null, 1.1 * k);
    }
  }
  _radSteam() {
    _d.set(-Math.sin(this.yaw), 0.5, -Math.cos(this.yaw)).normalize();
    const o = this.fxRng.sym(2.6), c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    _v.set(this.pos.x - s * 6.2 + c * o, this.pos.y + this.fxRng.range(6, 9), this.pos.z - c * 6.2 - s * o);
    this.game.fx.spawn('hv_steam', _v, _d, 1.3);
  }

  // ---- stomp
  _stomp(dt, tell) {
    const Q = HEAVY_AI.stomp, p = this.p, ph = this.phase, F = this.fx3, g = this.game;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), y = this.pos.y;
    if (this.atkStage === 'tell') {
      p.rear = 1; p.vents = 1.6; p.crouch = -0.2;
      this.turnWant = this.yawToTarget(); this.turnRate = 0.5;
      const k = Math.min(1, this.atkT / tell);
      if (F) F.mark(MARK.slam, this.pos.x, y, this.pos.z, Q.foot + 2, Q.foot + 2, 0, k, 1);
      if (this.atkT >= tell) {
        this._stageTo('slam'); p.rear = 0;
        _v.set(this.pos.x + s * 5, y + 0.3, this.pos.z + c * 5);
        g.fx.spawn('hv_slam', _v, null, 1.15); g.fx.spawn('shockwave', _v, null, 0.8);
        this._sound('heavy_stomp', this.pos, 0.7, 1); this._sound('explosion_large', this.pos, 0.8, 0.8);
        this.anim.kick(0, 0.8, -6);
        const t = this.target;
        if (t && this.distanceToTarget() < Q.foot && t.pos.y - y < 7) { this._strike(t, 'heavy_stomp', Q.footDamage, Q.impact, this.pos); if (t.motor) { _w.set(_dmg.dir.x * 40, 12, _dmg.dir.z * 40); t.motor.push(_w); } }
        this._wave(0); if (ph === 1) { this._wave(Q.again); this._volley(HEAVY_AI.sweep.under[1]); }
      }
    } else {
      p.rear = 0; p.crouch = 0.8;
      if (this.atkT >= Q.recover) this._endAttack();
    }
  }
  _wave(delay) {
    const w = this.waves.find((q) => !q.on); if (!w) return;
    w.on = true; w.r = 6; w.x = this.pos.x; w.y = this.pos.y; w.z = this.pos.z; w.hit = false; w.max = HEAVY_AI.stomp.reach[this.phase]; w.fxT = 0; w.delay = delay;
  }
  _waves(dt) {
    const Q = HEAVY_AI.stomp, F = this.fx3, g = this.game, p = this.target;
    for (let i = 0; i < WAVES; i++) {
      const w = this.waves[i];
      if (!w.on) continue;
      if (w.delay > 0) { w.delay -= dt; if (w.delay <= 0) { this.anim.kick(0, 0.3, -3); this._sound('heavy_stomp', this.pos, 0.85, 0.9); } continue; }
      const r0 = w.r;
      w.r += Q.speed * dt;
      const fade = Math.min(1, (w.max - w.r) / 12);
      if (F) { F.mark(MARK.ring, w.x, w.y, w.z, w.r * 1.035, w.r * 1.035, 0, 0, fade, Math.min(0.9, 9 / w.r)); F.wave(w.x, w.y, w.z, w.r, 3.4 * (0.5 + 0.5 * fade), fade); }
      w.fxT -= dt;
      if (w.fxT <= 0) {
        w.fxT = 0.05;
        const n = 5, a0 = w.r * 0.37;
        for (let k = 0; k < n; k++) { const a = a0 + k * Math.PI * 2 / n; _v.set(w.x + Math.sin(a) * w.r, w.y + 0.3, w.z + Math.cos(a) * w.r); g.fx.spawn('dust_kick', _v, null, 0.9); }
      }
      if (p && !w.hit) {
        const d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z), h = p.pos.y - this._ground(p.pos.x, p.pos.z);
        if (d > r0 - Q.band * 0.5 && d < w.r + Q.band * 0.5 && h < Q.clear && Math.abs(p.pos.y - w.y) < 8) {
          w.hit = true;
          _u.set(w.x, w.y, w.z);
          this._strike(p, 'heavy_stomp', Q.damage, Q.impact, _u);
          if (p.motor && p.motor.push) { _w.set(_dmg.dir.x * 16, 10, _dmg.dir.z * 16); p.motor.push(_w); }
        }
      }
      if (w.r >= w.max) w.on = false;
    }
  }

  _weapons(dt) { this.loadout.update(dt, this._trig); this._trig.LB = this._trig.RB = false; }

  // ---------------------------------------------------------------- searchlights
  _lights(dt) {
    const F = this.fx3, t = this.target, A = this.anim, n = this.nodes.lamps;
    if (!F) return;
    if (!this.alive) { A.lampK = this.deadTime < 1.3 ? (Math.floor(this.deadTime * 31) % 3 ? 0.1 : 0.8) : 0; if (A.lampK <= 0) { F.beamsOff(); return; } }
    if (this.staggered) A.lampK = Math.floor(this.game.time * 24) % 4 ? 0.7 : 0.1; else if (this.alive && this.state !== 'intro') A.lampK = 1;
    const k = 1 - Math.exp(-dt / HEAVY_AI.lampLag);
    if (t && this.alive && !this.staggered) { _v.set(t.pos.x, this._ground(t.pos.x, t.pos.z) + 1.5, t.pos.z); this.lampPt.lerp(_v, k); }
    // the beam cannot swing past the head's own arc
    let dx = this.lampPt.x - this.pos.x, dz = this.lampPt.z - this.pos.z; const l = Math.max(16, Math.hypot(dx, dz));
    const a = this.yaw + Math.max(-1.35, Math.min(1.35, wrapAngle(Math.atan2(dx, dz) - this.yaw)));
    dx = Math.sin(a) * l; dz = Math.cos(a) * l;
    n.updateWorldMatrix(true, false);
    const gx = this.pos.x + dx, gz = this.pos.z + dz, gy = this._ground(gx, gz), rad = 3.4 + l * 0.07;
    for (let i = 0; i < 2; i++) {
      _v.set(i ? -2.34 : 2.34, 0.34, 0.1).applyMatrix4(n.matrixWorld);
      _w.set(gx + Math.cos(a) * (i ? -1.6 : 1.6), gy + 1.2, gz - Math.sin(a) * (i ? -1.6 : 1.6));
      F.beam(i, _v, _w, rad, A.lampK * 0.1);
    }
    F.mark(MARK.pool, gx, gy, gz, rad * 1.7, rad * 2.1, a, 0, A.lampK * 0.3);
    // engine exhaust and phase-2 vent steam
    if (this.alive && !this.game.fx.freeze) {
      this.steamT -= dt;
      if (this.steamT <= 0) {
        this.steamT = this.phase ? 0.11 : 0.24;
        const s = Math.sin(this.yaw), c = Math.cos(this.yaw), sd = this.fxRng.chance(0.5) ? 1 : -1, x = sd * this.fxRng.range(1.5, 2.3);
        _v.set(this.pos.x + c * x - s * 4.4, this.pos.y + 12.8, this.pos.z - s * x - c * 4.4);
        this.game.fx.spawn('smoke', _v, null, this.phase ? 1.1 : 0.8);
        if (this.phase) { _v.set(this.pos.x + c * sd * 5.2 - s * 1.9, this.pos.y + 6.3, this.pos.z - s * sd * 5.2 - c * 1.9); _d.set(c * sd, 0.5, -s * sd).normalize(); this.game.fx.spawn('hv_steam', _v, _d, 1.2); }
        if (this.ap < this.apMax * 0.25 && this.fxRng.chance(0.5)) { this._hullPoint(_v); this.game.fx.spawn('fire_lick', _v, _up, 1.6); }
      }
    }
  }
  /** Random point on the casemate (world). */
  _hullPoint(out) {
    const R = this.fxRng, s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = R.sym(4.6), z = R.sym(5), y = R.range(5, 10.4);
    return out.set(this.pos.x + c * x + s * z, this.pos.y + y - this.anim.s.crouch, this.pos.z - s * x + c * z);
  }

  // ---------------------------------------------------------------- death
  onDeath() {
    this.fcCancel(); this._endAttack(false);
    if (this.flash) this.flash.off();
    const g = this.game;
    this.anim.dead = true; this.stage = 0; this.fxT = 0;
    this.vel.set(0, 0, 0);
    for (const s of this.shells) s.on = false;
    for (const w of this.waves) w.on = false;
    this.log.time = +this.fightTime.toFixed(2); this._event('killed');
    this.aimPoint(_v);
    g.fx.spawn('explosion_large', _v, null, 0.8); g.fx.spawn('arc_spark', _v, null, 3);
    this._sound('heavy_death', this.pos, 1, 1);
    this._sound('explosion_large', _v, 1, 1);
    g.slowmo(0.35, 1.1); g.cam.shake(0.6 * Math.max(0.4, this._near(160)));
  }

  _deadStep(dt) {
    const t = this.deadTime, p = this.p, g = this.game, R = this.fxRng, S = this.stage;
    if (t > 45) return;
    // 1. cook-offs walk over the hull while it still stands
    p.open = this.shieldGone ? 0 : 0.6; p.spin = 0; p.tracks = false; p.rear = 0;
    this.fxT -= dt;
    if (t < 2.9 && this.fxT <= 0) {
      this.fxT = R.range(0.1, 0.24);
      this._hullPoint(_v); g.fx.spawn('explosion_small', _v, null, R.range(0.9, 1.7));
      if (R.chance(0.6)) this._sound('explosion_small', _v, R.range(0.8, 1.1), 0.8);
      this.anim.kick(R.sym(0.3), R.sym(0.25), -1);
      g.cam.shake(0.2 * this._near(150));
    }
    // 2. the front legs give way
    if (t > 0.9) { p.crouch = Math.min(1.5, (t - 0.9) * 1.6); p.pitch = Math.min(0.15, (t - 0.9) * 0.12); p.roll = 0.05; }
    if (S === 0 && t > 1.3) {
      this.stage = 1;
      if (!this.shieldGone) this._breakShield(false);
      _v.set(this.pos.x + Math.sin(this.yaw) * 6, this.pos.y + 0.4, this.pos.z + Math.cos(this.yaw) * 6);
      g.fx.spawn('hv_slam', _v, null, 0.9); this._sound('heavy_stomp', this.pos, 0.6, 1);
    }
    // 3. the mortar magazine: the big one
    if (S === 1 && t > 2.9) {
      this.stage = 2;
      this.nodes.tubes.getWorldPosition(_v);
      g.fx.spawn('explosion_large', _v, null, 1.9);
      _v.y = this.pos.y + 5; g.fx.spawn('explosion_large', _v, null, 1.5); g.fx.spawn('shockwave', _v, null, 1.3); g.fx.spawn('debris', _v, null, 2);
      this._sound('explosion_large', this.pos, 0.7, 1);
      g.cam.shake(1.0 * Math.max(0.35, this._near(220))); g.hitstop(0.1);
      this.anim.launchShards(R);
      burnModel(this.root, burntMaterial()); for (const L of this.anim.leaves) if (L.on) burnModel(L.node, burntMaterial());
      this.burnt = [];
      const add = (o) => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.emissive && /_burnt$/.test(m.name) && !this.burnt.includes(m)) this.burnt.push(m); };
      this.root.traverse(add); this.anim.loose.traverse(add);
      this._emit('heavy:down');
    }
    // 4. onto its belly, legs splayed, tubes drooping
    if (t > 2.9) {
      const k = Math.min(1, (t - 2.9) / 0.55);
      p.crouch = 1.5 + 1.75 * k * k; p.pitch = 0.09; p.roll = -0.07; p.tube = 0.95 * k; p.mortarYaw = 0.35 * k; p.headPitch = 0.3 * k; p.headYaw = -0.3 * k;
      p.gunPitch[0] = 0.5 * k; p.gunPitch[1] = 0.32 * k;
      if (k < 1) for (const L of this.anim.legs) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), ox = L.side * 4.4 * dt, oz = (L.front ? 1 : -1) * 2.4 * dt; L.x += c * ox + s * oz; L.z += -s * ox + c * oz; L.yaw += L.side * (L.front ? 0.3 : -0.3) * dt; }
      if (S === 2 && k >= 1) {
        this.stage = 3;
        _v.copy(this.pos); _v.y += 0.4; g.fx.spawn('hv_slam', _v, null, 1.7); g.fx.spawn('dust_kick', _v, null, 4);
        this._sound('heavy_stomp', this.pos, 0.5, 1); g.cam.shake(0.8 * this._near(200)); this.anim.kick(0.3, 0.2, -3);
      }
      if (S === 3 && t > 5.0) { this.stage = 4; this._hullPoint(_v); g.fx.spawn('explosion_small', _v, null, 2); this._sound('explosion_small', _v, 0.8, 1); }
    }
    // the scorched steel cools from ember red to soot (acts are dark: a constant ember reads as paint)
    if (this.burnt) { const k = 0.06 + 0.94 * Math.exp(-(t - 2.9) / 0.9); for (const m of this.burnt) m.emissiveIntensity = k; }
    // 5. the wreck burns out
    if (t > 3 && !g.fx.freeze) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = t < 20 ? 0.45 : 0.9;
        _v.set(this.pos.x - Math.sin(this.yaw) * 2, this.pos.y + 7, this.pos.z - Math.cos(this.yaw) * 2);
        g.fx.spawn('iw_wreck_column', _v, null, t < 20 ? 0.85 : 0.6);
        if (t < 24) { this._hullPoint(_v); g.fx.spawn('fire_lick', _v, _up, 2.2); }
      }
    }
    this._pushPlayer(dt);
  }

  // ---------------------------------------------------------------- lifetime
  _releaseAll() {
    const E = this.game.enemies;
    if (E && E.sights) for (let i = 0; i < 2; i++) if (this.gunSights[i] >= 0) { E.sights.release(this.gunSights[i]); this.gunSights[i] = -1; }
    if (E && E.heavyFx) E.heavyFx.reset();
    this.game.scene.remove(this.anim.loose);
  }
  despawn() { if (this.spawned) this._releaseAll(); super.despawn(); }
  dispose() { this.despawn(); super.dispose(); }           // despawn needs the animator that super.dispose() frees
}

const SLUMP = { crouch: 1.5, pitch: 0.09, roll: 0.035, open: 0.8, rear: 0, spin: 0, tube: 0.6, headPitch: 0.3 };
const SIGHT_COL = [7.5, 0.6, 0.3];
