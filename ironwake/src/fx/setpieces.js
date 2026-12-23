// src/fx/setpieces.js — combat punctuation and death SET PIECES (owner: vfx + combat-feel lane).
//
//   kill confirm        the player's killing blow: a hard white-hot pop, a micro hitstop (28-50 ms by
//                       target weight) and a tiny FOV tick
//   finishing blow      HV-9 / rival kills: the enemies lane starts the slow motion; here it is held to
//                       FINISH.max seconds (the camera always stays with the player)
//   relay down          the shell only BREACHES it; the charge runs away in the open core (blue, arcs earthing
//                       round the tower, small cook-offs) -> CORE_T: blue-white core blast, the biggest thing on
//                       screen, the sector's lights die on it, the gun head falls off -> it burns on
//   HV-9 down           after the machine's own cook-offs (heavy.js): chained blasts inside the hull, a mast-high
//                       fire column that lights the yard for ~1.9 s, a dust wave, then a wreck with three seats of
//                       fire on it for 22 s, lit by them (hull, smoke, slab)
//   rival               open furnace slits (chest, back, shoulders) and an ember mane: the only machine that burns
//                       while it is alive. Sizes grow with distance so the mark holds at 70 m+
// Everything is a pooled list of timed cues on SIM time (slow motion stretches them), cleared on
// reset, randomness from the stream 'fx_setpiece'. No allocations after construction.
import * as THREE from 'three';
import { resetRigState } from '../player/rigreset.js';

export const FINISH = { max: 1.15, scale: 0.3 };
const STOP = { drone: 0.028, mt: 0.04, turret: 0.05 };   // s of hitstop (scale 0.05) on a player kill
const ARC = [2.4, 4.4, 8.5], EMBER = [1, 0.4, 0.11];
const CORE_T = 1.1;             // s from the kill to the relay's core blast (= models.js RELAY_BREAK.at, worldstate.js SURGE)
const VENT = { near: 14, far: 60, size: 0.0125, min: 0.32, max: 1.9, every: 0.045, speed: 9 };   // rival marks (m, m/s)
const _vo = { scale: 1, vel: null, normal: null, yaw: 0, incoming: null }, _c = new THREE.Vector3(), _s = new THREE.Vector3(), _f = new THREE.Vector3();
const MAXQ = 64;
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class SetPieces {
  constructor(game, fx) {
    this.game = game; this.fx = fx;
    this.rng = game.rng.stream('fx_setpiece');
    this.last = null;
    this.q = [];
    for (let i = 0; i < MAXQ; i++) this.q.push({ on: false, t: 0, kind: '', name: '', x: 0, y: 0, z: 0, s: 1, left: 0, every: 0, r: 0 });
    const ev = game.events;
    this.off = [
      ev.on('actor:killed', (e) => this._onKill(e)),
      ev.on('mission:relay-down', (e) => this._relay(e)),
      ev.on('heavy:down', (e) => this._heavyDown(e)),
      // the rival's rig persists across sessions like the player's (see player/rigreset.js)
      ev.on('boss:intro', (e) => { if (e.boss && e.boss.rig) resetRigState(e.boss.rig); }),
    ];
  }

  reset() { for (const c of this.q) c.on = false; this.maneT = 0; this.last = null; }

  /** A relay's own death blast is only the shell getting in: the core goes later (ART-12). */
  alias(name, pos) {
    const E = this.game.enemies;
    if (E && E.list) for (const a of E.list) {
      if (a.type === 'turret' && !a.alive && a.deadTime < 0.06 && Math.abs(a.pos.x - pos.x) + Math.abs(a.pos.z - pos.z) < 8) return 'sp_relay_breach';
    }
    return name;
  }

  /** Queue a cue `t` seconds from now. kind: 'fx' (spawn), 'arcs' (r = radius), 'glow', 'sound'. */
  cue(t, kind, name, x, y, z, s = 1, r = 0, left = 1, every = 0) {
    for (const c of this.q) {
      if (c.on) continue;
      c.on = true; c.t = t; c.kind = kind; c.name = name; c.x = x; c.y = y; c.z = z; c.s = s; c.r = r; c.left = left; c.every = every;
      return;
    }
  }

  _onKill(e) {
    const a = e && e.actor, g = this.game;
    if (!a || a === g.player) return;
    const type = e.type || a.type;
    if (type === 'boss') {
      g.slowmo(FINISH.scale, FINISH.max);
      this.cue(1.05, 'follow', 'sp_power_surge', a.pos.x, a.pos.y + 5, a.pos.z, 0.6);
      this.last = a;
      this._burn(a.pos.x, a.pos.y + 2.5, a.pos.z, 1.3, 0.8, 26);
      return;
    }
    if (type === 'heavy') return;   // heavy.js: slowmo(0.35, 1.1) + its own cook-off; see _heavyDown
    const mine = e.by === g.player || (e.by && e.by.team === 'player');
    if (!mine) return;
    const stop = STOP[type];
    if (stop) g.hitstop(stop);
    a.aimPoint(_p);
    this.fx.spawn('sp_kill', _p, null, type === 'drone' ? 0.6 : 1);
    if (g.cam && g.cam.fovKick) g.cam.fovKick(-1.2, 0.18);
  }

  _burn(x, y, z, t0, s, n) {
    this.cue(t0, 'fx', 'sp_ember_column', x, y, z, s, 0, n, 0.28);
    this.cue(t0, 'glow', '', x, y + 2, z, s, 0, 5, 2.2);
  }

  _relay(e) {
    const p = e && e.pos; if (!p) return;
    const r = this.rng, x = p.x, y = p.y, z = p.z, T = CORE_T;
    // 1. the charge runs away: arcs earth themselves round the tower, faster and wider, small fires break out
    this.cue(0.02, 'arcs', '', x, y + 10, z, 0.8, 9, 5, 0.1);
    this.cue(0.5, 'arcs', '', x, y + 9, z, 1.3, 17, 10, 0.055);
    for (let k = 0; k < 3; k++) this.cue(0.3 + k * 0.2, 'fx', 'explosion_small', x + r.sym(3), y + 2.5 + k * 2, z + r.sym(3), 0.55 + 0.1 * k);
    this.cue(0.62, 'fx', 'sp_power_surge', x, y + 8.5, z, 0.7);
    // 2. the core lets go: the largest event of the sequence, and the frame the sector goes dark on
    this.cue(T, 'fx', 'sp_core_blast', x, y + 8, z, 1);
    this.cue(T + 0.03, 'fx', 'explosion_large', x, y + 7, z, 1.7);
    this.cue(T, 'sound', 'explosion_large', x, y + 6, z, 0.75);
    this.cue(T + 0.05, 'fx', 'shockwave', x, y + 0.6, z, 1.2);
    this.cue(T + 0.08, 'fx', 'sp_dust_wave', x, y + 0.8, z, 0.8);
    this.cue(T + 0.06, 'fx', 'debris', x, y + 8, z, 2);
    this.cue(T + 0.45, 'arcs', '', x, y + 6, z, 0.8, 9, 14, 0.24);
    // 3. and burns
    this._burn(x, y + 3, z, T + 0.5, 0.8, 40);
    this._fires(x, y, z, T + 0.5, 3.2, 6.5, 0.9, 60);
  }

  /** Two or three seats of fire round (x, z), the ground light under them, the flicker on whatever stands there. */
  _fires(x, y, z, t0, r0, h, s, n) {
    const r = this.rng, a0 = r.next() * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const a = a0 + k * 2.1 + r.sym(0.4), q = r0 * (k ? 1 : 0.3);
      this.cue(t0 + k * 0.05, 'fx', 'sp_wreck_fire', x + Math.sin(a) * q, y + (k ? h * (0.2 + 0.3 * k) : h), z + Math.cos(a) * q, s * (k === 1 ? 1.25 : 0.9), 0, n, 0.15);
    }
    this.cue(t0, 'fx', 'sp_fire_pool', x, y + 1, z, s);
    this.cue(t0 + 0.4, 'fx', 'sp_ember_light', x + Math.sin(a0 + 2.1) * (r0 + 4), y + 2.5, z + Math.cos(a0 + 2.1) * (r0 + 4), s, 0, Math.round(n * 0.75), 0.2);
  }

  _heavyDown(e) {
    const h = (e && (e.enemy || e.actor)) || this.game.enemies.heavy;
    if (!h) return;
    const r = this.rng, x = h.pos.x, y = h.pos.y, z = h.pos.z;
    // 1. the magazine burns off as a torch, mast high, and lights the yard
    this.cue(0.04, 'fx', 'sp_fire_column', x, y + 8, z, 1, 0, 32, 0.06);
    this.cue(0.04, 'fx', 'sp_fire_light', x, y + 16, z, 1, 0, 18, 0.105);
    this.cue(0.06, 'fx', 'sp_dust_wave', x, y + 0.8, z, 1);
    this.cue(0.1, 'arcs', '', x, y + 8, z, 1.2, 13, 16, 0.12);
    this.cue(0.12, 'fx', 'debris', x, y + 12, z, 2);
    // 2. the rest cooks off inside the hull, one compartment after the other
    for (let k = 0; k < 4; k++) this.cue(0.24 + k * 0.21, 'fx', 'explosion_small', x + r.sym(5.5), y + 4 + r.next() * 5, z + r.sym(5.5), 1.4 + 0.25 * (k & 1));
    this.cue(0.94, 'fx', 'explosion_large', x + r.sym(3), y + 6, z + r.sym(3), 1.1);
    this.cue(0.94, 'sound', 'explosion_large', x, y + 6, z, 0.85);
    this.cue(0.98, 'fx', 'dust_kick', x, y + 0.5, z, 3);
    // 3. a burning wreck
    this._burn(x, y + 5, z, 1.8, 1.1, 60);
    this._fires(x, y, z, 1.5, 5.5, 7.2, 1.5, 150);
  }

  /** The rival's furnace slits and ember mane, every step (see the header). Node positions come from the rig. */
  _rival(dt) {
    const g = this.game, b = g.enemies && g.enemies.boss, cam = g.camera;
    if (!b || !b.alive || !b.rig || !b.root.visible || !cam) return;
    const rig = b.rig, hot = b.phase === 1;
    rig.getNodeWorld('shoulder_L', _a); rig.getNodeWorld('shoulder_R', _b);
    const W = _a.distanceTo(_b); if (!(W > 0.3)) return;
    _c.addVectors(_a, _b).multiplyScalar(0.5);
    _f.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)); _s.set(_f.z, 0, -_f.x);
    const d = Math.max(1, cam.position.distanceTo(_c)), V = VENT;
    const face = ((cam.position.x - _c.x) * _f.x + (cam.position.z - _c.z) * _f.z) / d;      // 1 = seen from the front
    const fade = Math.min(1, Math.max(0.35, (d - V.near) / (V.far - V.near)));
    const beat = 0.86 + 0.14 * Math.sin(g.time * (hot ? 19 : 7)), S = Math.min(V.max, Math.max(V.min, d * V.size)) * beat * (hot ? 1.3 : 1);
    const ease = (v) => { const u = Math.min(1, Math.max(0, (v + 0.2) / 0.7)); return u * u * (3 - 2 * u); };
    _vo.vel = null;
    // chest slit (front half) and the two slits beside the back booster (rear half)
    let k = ease(face) * Math.sqrt(fade);
    if (k > 0.05) { _p.copy(_c).addScaledVector(_f, W * 0.8); _p.y -= W * 0.28; _vo.scale = S * 1.1 * k; this.fx.spawn('sp_rival_vent', _p, null, _vo); }
    k = ease(-face) * Math.sqrt(fade);
    if (k > 0.05) for (let i = -1; i <= 1; i += 2) {
      _p.copy(_c).addScaledVector(_f, -W * 0.75).addScaledVector(_s, i * W * 0.34); _p.y -= W * 0.1;
      _vo.scale = S * 0.95 * k; this.fx.spawn('sp_rival_vent', _p, null, _vo);
    }
    // ember mane off the shoulders while it moves (always in phase 2)
    const v = b.motor ? b.motor.vel : null, sp = v ? v.length() : 0;
    this.maneT = (this.maneT || 0) - dt;
    if (this.maneT > 0 || (sp < V.speed && !hot)) return;
    this.maneT = V.every * (hot ? 0.7 : 1);
    const side = (this.maneK = (this.maneK || 0) + 1) % 2 ? _a : _b;
    _p.copy(side).addScaledVector(_f, -W * 0.45); _p.y += W * 0.15;
    if (v) { _s.copy(v).multiplyScalar(0.35); _vo.vel = _s; }
    _vo.scale = Math.min(1.6, Math.max(0.8, d / 55)) * (hot ? 1.2 : 0.9);
    this.fx.spawn('sp_rival_mane', _p, null, _vo);
    _vo.vel = null;
  }

  _arcs(c) {
    // jagged leaders from the hull down to the slab, plus short ones crawling over it
    const r = this.rng, phys = this.game.physics;
    for (let k = 0; k < 3; k++) {
      const an = r.next() * Math.PI * 2, R = c.r * r.range(0.35, 1);
      _a.set(c.x + r.sym(2), c.y + r.sym(2.5), c.z + r.sym(2));
      _b.set(c.x + Math.cos(an) * R, 0, c.z + Math.sin(an) * R);
      _b.y = k === 2 ? c.y + r.sym(5) : phys.groundHeight(_b.x, _b.z) + 0.1;
      const n = r.int(7, 11), life = r.range(0.05, 0.13), w = r.range(0.2, 0.42) * c.s;
      let px = _a.x, py = _a.y, pz = _a.z;
      for (let i = 1; i <= n; i++) {
        const f = i / n, j = i === n ? 0 : 1.7 * Math.sin(f * Math.PI);
        const x = _a.x + (_b.x - _a.x) * f + r.sym(j), y = _a.y + (_b.y - _a.y) * f + r.sym(j), z = _a.z + (_b.z - _a.z) * f + r.sym(j);
        this.fx.bolt(px, py, pz, x, y, z, life, ARC, w * (1 - 0.4 * f));
        px = x; py = y; pz = z;
      }
      if (k === 0) this.fx.spawn('arc_spark', _b, _up, 1.4);
    }
  }

  update(dt) {
    if (this.fx.freeze) return;
    const g = this.game, fx = this.fx;
    this._rival(dt);
    for (const c of this.q) {
      if (!c.on || (c.t -= dt) > 0) continue;
      _p.set(c.x, c.y, c.z);
      if (c.kind === 'follow' && this.last) { this.last.aimPoint(_p); fx.spawn(c.name, _p, null, c.s); }
      else if (c.kind === 'fx') fx.spawn(c.name, _p, null, c.s);
      else if (c.kind === 'arcs') this._arcs(c);
      else if (c.kind === 'glow') fx.glow(_p, EMBER, 150 * c.s, 46 * c.s, c.every * 1.8, 0.5);
      else if (c.kind === 'sound') g.audio.play(c.name, { pos: _p, pitch: c.s });
      if (--c.left > 0) c.t += c.every; else c.on = false;
    }
  }

  dispose() { for (const f of this.off) f(); this.off.length = 0; }
}
