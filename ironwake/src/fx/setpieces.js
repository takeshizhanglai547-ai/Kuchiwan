// src/fx/setpieces.js — combat punctuation and death SET PIECES (owner: vfx + combat-feel lane).
//
//   kill confirm        the player's killing blow: a hard white-hot pop, a micro hitstop (28-50 ms by
//                       target weight) and a tiny FOV tick
//   finishing blow      HV-9 / rival kills: the enemies lane starts the slow motion; here it is held to
//                       FINISH.max seconds (the camera always stays with the player)
//   relay down          power surge (blue overload, arcs earthing around the tower) -> core blast ->
//                       cook-offs up the mast -> shock over the yard -> an ember column that burns on
//   HV-9 down / rival   after the machine's own cook-off sequence (heavy.js / boss.js): pressure wave,
//                       burning fragments, arcs over the hull, a long ember column lit from inside
// Everything is a pooled list of timed cues on SIM time (slow motion stretches them), cleared on
// reset, randomness from the stream 'fx_setpiece'. No allocations after construction.
import * as THREE from 'three';
import { resetRigState } from '../player/rigreset.js';

export const FINISH = { max: 1.15, scale: 0.3 };
const STOP = { drone: 0.028, mt: 0.04, turret: 0.05 };   // s of hitstop (scale 0.05) on a player kill
const ARC = [2.4, 4.4, 8.5], EMBER = [1, 0.4, 0.11];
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

  reset() { for (const c of this.q) c.on = false; }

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
    const r = this.rng, x = p.x, y = p.y, z = p.z;
    // 1. overload: arcs earth themselves around the tower while the core flares
    this.cue(0.02, 'arcs', '', x, y + 11, z, 1, 15, 9, 0.07);
    this.cue(0.12, 'fx', 'sp_power_surge', x, y + 10, z, 1);
    // 2. cook-offs walk up the mast
    for (let k = 0; k < 4; k++) this.cue(0.34 + k * 0.17, 'fx', 'explosion_small', x + r.sym(3.5), y + 3 + k * 3, z + r.sym(3.5), 1.2 + 0.15 * k);
    // 3. the core lets go
    this.cue(1.12, 'fx', 'explosion_large', x, y + 6, z, 1.55);
    this.cue(1.12, 'sound', 'explosion_large', x, y + 6, z, 0.75);
    this.cue(1.16, 'fx', 'shockwave', x, y + 0.6, z, 1.2);
    this.cue(1.16, 'fx', 'debris', x, y + 8, z, 2);
    this.cue(1.4, 'arcs', '', x, y + 7, z, 0.8, 9, 14, 0.22);
    // 4. and burns
    this._burn(x, y + 3, z, 1.5, 0.85, 40);
  }

  _heavyDown(e) {
    const h = (e && (e.enemy || e.actor)) || this.game.enemies.heavy;
    if (!h) return;
    const r = this.rng, x = h.pos.x, y = h.pos.y, z = h.pos.z;
    this.cue(0.03, 'fx', 'shockwave', x, y + 0.6, z, 1.7);
    this.cue(0.1, 'arcs', '', x, y + 8, z, 1.2, 13, 16, 0.12);
    this.cue(0.12, 'fx', 'debris', x, y + 12, z, 2);
    this.cue(0.3, 'fx', 'explosion_small', x + r.sym(5), y + 7, z + r.sym(5), 1.8);
    this.cue(0.62, 'fx', 'explosion_large', x + r.sym(3), y + 6, z + r.sym(3), 1.1);
    this.cue(0.62, 'sound', 'explosion_large', x, y + 6, z, 0.85);
    this.cue(0.66, 'fx', 'dust_kick', x, y + 0.5, z, 3);
    this._burn(x, y + 5, z, 0.9, 1.3, 60);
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
