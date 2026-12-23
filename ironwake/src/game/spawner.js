// src/game/spawner.js — brings the units of an encounter site onto the pier: entrances (thruster
// drops, vaults off the silos, dives out of the smoke, relay launches), posts (marksman perch, close
// guard), squad leaders, and the power-down of leftovers. Table: encounters.js. Owner: stage lane.
//
// Scripted flight only sets a unit's velocity AFTER its own update (mission order 600 > enemies 200);
// the unit stays a normal, shootable enemy during its entrance.
import * as THREE from 'three';
import { Loadout, WEAPONS } from '../weapons/weapons.js';
import { RELAY_AI } from '../enemies/turret.js';
import { MT_AI } from '../enemies/mt.js';
import { pointFree } from '../enemies/ai.js';
import { setArmour } from './difficulty.js';

const GRAVITY = 30;                  // MT.update integrates this
const DROP = { height: 74, fall: 36, brakeAt: 19, brake: 13, flareLead: 1.1 };
const LEAD = { ap: 5, name: 'PK-2L SQUAD LEADER' };
const SNIPER = { ap: 0.8, name: 'PK-2S MARKSMAN' };

// One heavy round behind a 1.15 s laser: a sidestep or quick boost at the glint always slips it.
if (!WEAPONS.pk2_marksman) {
  WEAPONS.pk2_marksman = {
    id: 'pk2_marksman', name: 'PK-2S LONG RIFLE', type: 'ballistic', damage: 520, impact: 420, directHitMul: 1.3,
    speed: 760, range: 420, spread: 0.12, auto: true, fireInterval: 4.6, burst: 1, burstInterval: 0.1,
    ammo: Infinity, projectile: 'bullet', tracerColor: [8, 3.4, 1.2], tracerWidth: 0.55, tracerLength: 34,
    muzzleFx: 'muzzle_cannon', muzzleScale: 0.45, impactFx: 'impact_sparks', impactScale: 1.6, sound: 'cannon',
  };
}
const SNIPER_FC = { ...MT_AI.fire, group: 'sniper', aimTime: 1.15, glintAt: 0.24, errStart: 9, errEnd: 0.2, errTau: 0.3, sightWidth: 0.16, sightPx: 2.6, sightColor: [5.2, 1.3, 8.5], glintScale: 1.9, tell: 'sniper', retry: 0.8 };

/** Entrance effects (fx library format). */
const FX = {
  // landing-zone flare: a red magnesium glow with a rising smoke thread, spawned every few steps
  st_lz_flare: [
    { shape: 'glow', count: [1, 1], life: [0.09, 0.12], size: [2.2, 1.6], color0: [6, 0.8, 0.4], alpha: [0.9, 0.2], nosoft: true, legible: 0.6 },
    { shape: 'spark', count: [1, 3], life: [0.2, 0.5], speed: [6, 16], dirMode: 'up', cone: 40, size: [0.14, 0.05], stretch: 0.03, color0: [6, 1.6, 0.8], color1: [1.6, 0.2, 0.05], heat: [1, 0.3], gravity: 20 },
    { shape: 'puff', count: [1, 1], life: [1.4, 2.2], speed: [5, 9], dirMode: 'up', cone: 10, size: [0.7, 3.6], sizePow: 1.6, color0: [0.42, 0.16, 0.13], alpha: [0.42, 0], fadeIn: 0.08, erode: [0.06, 0.66], drag: 0.8, rise: 3, turb: 1.4, lit: true },
  ],
  // retro-thruster under a dropping walker
  st_retro: [
    { shape: 'fire', count: [1, 1], life: [0.1, 0.16], speed: [16, 24], dirMode: 'dir', cone: 6, size: [1.6, 3.2], color0: [0.2, 0.18, 0.16], alpha: [1, 0], heat: [1.1, 0.8], add: [1, 0.6], erode: [0.02, 0.3], inherit: 1, nosoft: true },
    { shape: 'glow', count: [1, 1], life: [0.04, 0.05], size: [2.8, 1.8], color0: [4.2, 2.0, 0.7], alpha: [0.7, 0], heat: [1, 1], inherit: 1, nosoft: true },
    { shape: 'puff', count: [1, 1], life: [0.8, 1.4], speed: [8, 14], dirMode: 'dir', cone: 18, size: [1.2, 5], sizePow: 1.8, color0: [0.4, 0.38, 0.35], alpha: [0.28, 0], fadeIn: 0.05, erode: [0.1, 0.68], drag: 2.5, rise: 1, turb: 1, lit: true },
  ],
};

const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);
const _sp = { pos: new THREE.Vector3(), yaw: 0 };
const _sfx = { pos: null, pitch: 1, volume: 1 };
const _hits = [], _spot = { x: 0, y: undefined, z: 0 };

/** `plan()` of a unit that guards a post: it repositions inside its radius and never leaves it. */
function holdPlan() {
  const r = this.holdR;
  this.planT = this.rng.range(MT_AI.replan[0], MT_AI.replan[1]);
  this.holdT = this.rng.range(MT_AI.hold[0], MT_AI.hold[1]);
  this.goal.copy(this.home); this.goalKind = 'hold'; this.goalSkate = false;
  if (r < 10) { this.setState('hold'); return; }
  for (let i = 0; i < 5; i++) {
    const a = this.rng.range(0, Math.PI * 2), k = this.rng.range(0.3, 0.9) * r;
    const x = this.home.x + Math.sin(a) * k, z = this.home.z + Math.cos(a) * k;
    if (pointFree(this.game.physics, x, z, 4)) { this.goal.set(x, this.home.y, z); break; }
  }
  this.setState('move');
}

const MAXQ = 24;
/** Rescue of units that left the playable pier: margin outside the bounds (m), depth below ground, check period. */
const LOST = { edge: 1.5, below: 3, every: 0.5, inside: 1.6 };

export class Spawner {
  constructor(game, hooks = {}) {
    this.game = game;
    this.hooks = hooks;   // { signal(name), spotterDown() } from the mission
    this.apMul = 1;       // difficulty
    this.queue = [];      // units waiting for their delay
    this.flights = [];    // units on a scripted entrance
    this.holds = [];      // units tied to a post
    this.rallies = [];    // units that call for help once they are hurt
    this.spotter = null;  // the walker that directs mortar fire
    this.lostT = 0; this.rescues = 0;
    for (let i = 0; i < MAXQ; i++) {
      this.queue.push({ on: false, unit: null, group: -1, act: null, t: 0, flareT: 0 });
      this.flights.push({ e: null, drop: false, vx: 0, vz: 0, t: 0, fxT: 0 });
      this.holds.push({ e: null, r: 0 });
      this.rallies.push({ e: null, at: 0, signal: '' });
    }
    this.downT = -1;
    this.act = null;
    this._warned = false;
  }

  reset() {
    if (this.game.fx.register) for (const k in FX) this.game.fx.register(k, FX[k]);
    for (const q of this.queue) { q.on = false; q.unit = null; }
    for (const f of this.flights) f.e = null;
    for (const h of this.holds) h.e = null;
    for (const r of this.rallies) r.e = null;
    this.spotter = null; this.lostT = 0; this.rescues = 0;
    this.downT = -1; this.act = null;
  }

  /** A new act begins: whatever the last one still had on the way stays home. */
  beginAct(actId) {
    this.act = actId; this.spotter = null;
    for (const q of this.queue) { q.on = false; q.unit = null; }
    for (const r of this.rallies) r.e = null;
  }

  /** Queue every unit of a site. `group` tags the units for the director's kill bookkeeping. */
  bring(site, group, actId) {
    this.act = actId;
    for (const u of site) {
      const q = this.queue.find((s) => !s.on);
      if (!q) { console.warn('[spawner] queue full'); return; }
      // a drop is announced by a flare on the landing zone first
      q.on = true; q.unit = u; q.group = group; q.act = actId; q.flareT = 0;
      q.t = (u.delay || 0) + (u.entry === 'drop' ? DROP.flareLead : 0);
      if (q.t <= 0) { q.on = false; this._spawn(u, group); }
    }
  }
  get busy() { for (const q of this.queue) if (q.on) return true; return false; }

  /** Everything that belongs to an earlier act powers down, one after the other. */
  standDown(delay = 1.2) { this.downT = delay; }

  _yawTo(x, z) { const p = this.game.player; return p ? Math.atan2(p.pos.x - x, p.pos.z - z) : 0; }

  _spawn(u, group) {
    const e = this._make(u, group);
    if (!e) return null;
    e.encGroup = group; e.encAct = this.act;
    const k = this.apMul * (u.ap || 1) * (u.lead ? LEAD.ap : 1) * (u.sniper ? SNIPER.ap : 1);
    setArmour(e, k * (e.missionType === 'heavy' ? 8 : 1));
    if (u.role && e.role) { e.role = u.role; e.side = u.side || e.side; }
    if (u.digIn) e.coverBias = u.digIn;
    if (u.spotter) this.spotter = e;
    if (u.rally) { const r = this.rallies.find((s) => !s.e); if (r) { r.e = e; r.at = u.rally.at; r.signal = u.rally.signal; } }
    if (u.link !== undefined) {
      const L = this.game.enemies.list;
      for (let i = 0; i < L.length; i++) if (L[i].type === 'turret' && L[i].alive && L[i].relayIndex === u.link) L[i].linkTo(e);
    }
    return e;
  }
  _make(u) {
    const g = this.game, E = g.enemies, sp = g.arena.spawns;
    if (!E) return null;
    let e = null;
    if (u.type === 'turret') {
      const m = sp.relay[u.relay]; if (!m) return null;
      e = E.spawn('turret', m);
      e.relayIndex = u.relay;
      e.calls = RELAY_AI.reinforce.calls - (u.calls || 0);
      if (u.callIn !== undefined) e.callT = u.callIn;
    } else if (u.type === 'boss') {
      e = E.spawn('boss', pickBossSpawn(g, Array.isArray(sp.boss) ? sp.boss : [sp.boss]));
    } else if (u.type === 'heavy') {
      e = this._heavy(u);
    } else if (u.entry === 'relay') {
      const m = sp.relay[u.relay]; if (!m) return null;
      const a = this._yawTo(m.pos.x, m.pos.z) + (u.delay || 0) * 5;
      _sp.pos.set(m.pos.x + Math.sin(a) * 3, m.pos.y + 15, m.pos.z + Math.cos(a) * 3); _sp.yaw = a;
      e = E.spawn(u.type, _sp);
      if (e.launch) e.launch(RELAY_AI.reinforce.up + (u.delay || 0) * 10);
      g.fx.spawn('iw_launch', _sp.pos, null, 1.2);
      this._sound('missile_launch', _sp.pos, 0.7);
    } else if (u.entry === 'dive') {
      _sp.pos.set(u.x, u.y, u.z); _sp.yaw = this._yawTo(u.x, u.z);
      e = E.spawn(u.type, _sp);
      if (e.launch) e.launch(-26);
      g.fx.spawn('smoke', _sp.pos, null, 2);
    } else {
      e = this._walker(u);
    }
    return e;
  }

  _walker(u) {
    const g = this.game, E = g.enemies;
    const vault = u.entry === 'vault', drop = u.entry === 'drop';
    if (vault) _sp.pos.set(u.from[0], u.from[1], u.from[2]);
    else this._free(u, _sp.pos, 3.4);
    const lx = vault ? u.x : _sp.pos.x, lz = vault ? u.z : _sp.pos.z;
    if (drop) _sp.pos.y += DROP.height;
    _sp.yaw = vault ? Math.atan2(u.x - u.from[0], u.z - u.from[2]) : this._yawTo(lx, lz);
    const e = E.spawn(u.type, _sp);
    if (u.lead) { e.name = LEAD.name; e.lunge.on = this.act === 'mt_squad'; }
    if (u.sniper) {
      e.name = SNIPER.name;
      e.loadout = new Loadout(g, e, { R: 'pk2_marksman' });
      e.loadout.slots.R.cooldownT = 1.5;
      e.fcCfg = SNIPER_FC;
    }
    if (u.hold) {
      e.holdR = u.hold; e.plan = holdPlan; e.role = u.lead ? 'rush' : 'anchor';
      if (u.hold < 10) e.evadeCd = Infinity;         // no evasive skate off a roof
      const h = this.holds.find((s) => !s.e); if (h) { h.e = e; h.r = u.hold; }
    }
    if (vault || drop) {
      const f = this.flights.find((s) => !s.e);
      if (f) {
        f.e = e; f.drop = drop; f.t = 0; f.fxT = 0; f.vx = f.vz = 0;
        if (vault) {
          const dx = u.x - u.from[0], dz = u.z - u.from[2], T = Math.max(1.5, Math.hypot(dx, dz) / 26);
          f.vx = dx / T; f.vz = dz / T;
          e.vel.set(f.vx, (-u.from[1] + 0.5 * GRAVITY * T * T) / T, f.vz);
          g.fx.spawn('dust_kick', _sp.pos, null, 1.6);
          g.fx.spawn('st_retro', _sp.pos, _down, 1.3);
          this._sound('jump', _sp.pos, 0.8);
        } else e.vel.set(0, -DROP.fall * 0.7, 0);
      }
    }
    return e;
  }

  /** HV-9 "BULWARK"; without the class (or if it throws) an up-armoured leader stands in for it. */
  _heavy(u) {
    const E = this.game.enemies;
    this._free(u, _sp.pos, 8);
    _sp.yaw = this._yawTo(_sp.pos.x, _sp.pos.z);
    try {
      return E.spawn('heavy', _sp);
    } catch (err) {
      if (!this._warned) { this._warned = true; console.warn(`[spawner] no 'heavy' enemy (${err.message}); fielding a substitute`); }
      const e = E.spawn('mt', _sp);
      e.name = 'HV-9 BULWARK'; e.missionType = 'heavy';
      e.alert(0.5);
      return e;
    }
  }

  /**
   * Soft-lock guard: an objective that ends up outside the pier, under the slab or inside a solid
   * for good can never be destroyed. Bring a lost walker or drone back to free ground near its post.
   */
  _rescue() {
    const ph = this.game.physics, B = ph.bounds, L = this.game.enemies ? this.game.enemies.list : [];
    for (let i = 0; i < L.length; i++) {
      const e = L[i];
      if (!e.alive || (e.type !== 'mt' && e.type !== 'drone') || e.encAct === undefined || this._flying(e)) continue;
      const x = e.pos.x, y = e.pos.y, z = e.pos.z, k = LOST.inside * 0.5;
      let lost = !(x > B.minX - LOST.edge && x < B.maxX + LOST.edge && z > B.minZ - LOST.edge && z < B.maxZ + LOST.edge && y > -LOST.below && y < B.maxY + 40);
      if (!lost && e.type === 'mt') {                       // buried: its middle sits inside a collider twice in a row
        const inside = ph.queryBox(x - k, y + 2, z - k, x + k, y + 3, z + k, _hits) > 0;
        e._buried = inside ? (e._buried || 0) + 1 : 0;
        lost = e._buried >= 4;
      }
      if (!lost) continue;
      this.rescues++; e._buried = 0;
      const home = e.home && Number.isFinite(e.home.x) ? e.home : _p.set(0, 0, 0);
      _spot.x = Math.max(B.minX + 25, Math.min(B.maxX - 25, home.x)); _spot.z = Math.max(B.minZ + 25, Math.min(B.maxZ - 25, home.z)); _spot.y = e.holdR < 10 ? home.y : undefined;
      this._free(_spot, _q, 3.4);
      if (e.type === 'drone') _q.y += 30;
      e.pos.copy(_q); if (e.prevPos) e.prevPos.copy(_q); e.vel.set(0, 0, 0);
      if (e.home) e.home.copy(_q);
    }
  }
  _flying(e) { for (let i = 0; i < MAXQ; i++) if (this.flights[i].e === e) return true; return false; }

  /** The table is validated against today's arena; if a prop moved onto a spot, step aside. */
  _free(u, out, r) {
    const ph = this.game.physics;
    if (u.y !== undefined) return out.set(u.x, u.y, u.z);
    out.set(u.x, ph.groundHeight(u.x, u.z), u.z);
    if (pointFree(ph, u.x, u.z, r)) return out;
    for (let ring = 1; ring <= 6; ring++) for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, x = u.x + Math.sin(a) * ring * 5, z = u.z + Math.cos(a) * ring * 5;
      if (pointFree(ph, x, z, r)) return out.set(x, ph.groundHeight(x, z), z);
    }
    return out;
  }

  _sound(id, pos, pitch = 1, volume = 1) { _sfx.pos = pos; _sfx.pitch = pitch; _sfx.volume = volume; this.game.audio.play(id, _sfx); }

  update(dt) {
    const g = this.game;
    for (let i = 0; i < MAXQ; i++) {
      const q = this.queue[i];
      if (!q.on) continue;
      q.t -= dt;
      if (q.unit.entry === 'drop' && q.t <= DROP.flareLead) {
        q.flareT -= dt;
        if (q.flareT <= 0) { q.flareT = 0.06; this._free(q.unit, _p, 3.4); _p.y += 0.4; g.fx.spawn('st_lz_flare', _p, null, 1); }
      }
      if (q.t <= 0) { q.on = false; this._spawn(q.unit, q.group); }
    }
    for (let i = 0; i < MAXQ; i++) {
      const f = this.flights[i], e = f.e;
      if (!e) continue;
      if (!e.alive || !e.spawned) { f.e = null; continue; }
      f.t += dt;
      const alt = e.pos.y - g.physics.groundHeight(e.pos.x, e.pos.z);
      if (f.t > 0.3 && (e.contact.grounded || f.t > 6)) {   // touchdown
        f.e = null;
        e.vel.x *= 0.25; e.vel.z *= 0.25;
        e.home.set(e.pos.x, e.pos.y, e.pos.z);
        g.fx.spawn('dust_kick', e.pos, null, 2);
        g.fx.spawn('iw_skid', e.pos, null, 1.4);
        this._sound('land', e.pos, 0.85);
        const p = g.player, d = p ? p.pos.distanceTo(e.pos) : 999;
        if (d < 140) g.cam.shake(0.22 * (1 - d / 140));
        e.alert(0.15);
        continue;
      }
      e.vel.x = f.vx; e.vel.z = f.vz;
      let burn = !f.drop && f.t < 0.35;
      if (f.drop) {
        const cap = alt > DROP.brakeAt ? DROP.fall : DROP.brake;
        if (e.vel.y < -cap) e.vel.y += (-cap - e.vel.y) * Math.min(1, dt * (alt > DROP.brakeAt ? 60 : 9));
        burn = alt < DROP.brakeAt + 6;
      }
      f.fxT -= dt;
      if (burn && f.fxT <= 0) {
        f.fxT = 0.034;
        const s = Math.sin(e.yaw) * 1.1, c = Math.cos(e.yaw) * 1.1;
        _p.set(e.pos.x + c, e.pos.y + 1.4, e.pos.z - s); g.fx.spawn('st_retro', _p, _down, 1);
        _q.set(e.pos.x - c, e.pos.y + 1.4, e.pos.z + s); g.fx.spawn('st_retro', _q, _down, 1);
      }
    }
    for (let i = 0; i < MAXQ; i++) {
      const h = this.holds[i], e = h.e;
      if (!e) continue;
      if (!e.alive || !e.spawned) { h.e = null; continue; }
      const dx = e.pos.x - e.home.x, dz = e.pos.z - e.home.z, d = Math.hypot(dx, dz);
      if (d > h.r) {
        const k = h.r / d;
        e.pos.x = e.home.x + dx * k; e.pos.z = e.home.z + dz * k;
        e.vel.x *= 0.5; e.vel.z *= 0.5; e.stepDir = -e.stepDir; e.stepT = 0.8;
      }
    }
    for (let i = 0; i < MAXQ; i++) {
      const r = this.rallies[i], e = r.e;
      if (!e) continue;
      if (!e.alive || !e.spawned) { r.e = null; continue; }
      if (e.ap > e.apMax * r.at) continue;
      r.e = null;
      if (e.role) { e.role = 'rush'; e.evadeK = 0.5; if (e.plan) e.plan(); }
      if (this.hooks.signal) this.hooks.signal(r.signal);
    }
    if (this.spotter && !this.spotter.alive) { this.spotter = null; if (this.hooks.spotterDown) this.hooks.spotterDown(); }
    this.lostT -= dt;
    if (this.lostT <= 0) { this.lostT = LOST.every; this._rescue(); }
    if (this.downT >= 0) {
      this.downT -= dt;
      if (this.downT < 0) {
        const L = g.enemies.list;
        for (let i = 0; i < L.length; i++) {
          const e = L[i];
          if (!e.alive || e.encAct === this.act || (e.type !== 'mt' && e.type !== 'drone')) continue;
          e.uplinkLost = true;                       // not a kill on the books
          e.aimPoint(_p); g.fx.spawn('arc_spark', _p, null, 1.8);
          e.kill(null);
          this.downT = 0.32;
          break;
        }
      }
    }
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
/**
 * Pick the boss entry point: the candidate whose distance to the player is closest to
 * `ideal` meters AND that has a clear line of sight (so the drop-in is seen).
 */
export function pickBossSpawn(game, candidates, ideal = 100) {
  const p = game.player;
  if (!p || !candidates.length) return candidates[0];
  let best = null, bestScore = Infinity;
  for (const c of candidates) {
    const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z);
    _a.set(p.pos.x, p.pos.y + 7, p.pos.z);
    _b.set(c.pos.x, c.pos.y + 7, c.pos.z);
    const los = game.physics.lineOfSight(_a, _b);
    const score = Math.abs(d - ideal) + (los ? 0 : 1000) + (d < 40 ? 500 : 0);
    if (score < bestScore) { bestScore = score; best = c; }
  }
  // Face the player.
  best.yaw = Math.atan2(p.pos.x - best.pos.x, p.pos.z - best.pos.z);
  return best;
}
