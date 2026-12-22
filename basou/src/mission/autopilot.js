// 任務用の自動運転（純粋追跡）。v.setControls だけで走らせる。詰まったら経路上へ置き直す。
import { angDiff, clamp } from './util.js';
export class Autopilot {
  constructor(game, v, path, { speed = 7, loop = false, onEnd = null, target = null, ram = false, lookahead = 7, rubber = null } = {}) {
    Object.assign(this, { game, v, path, speed, loop, onEnd, target, ram, lookahead, rubber }); this.i = 0; this.stuck = 0; this.rev = 0; this.done = false; this.paused = 0; this.traveled = 0;
  }
  setTarget(t) { this.target = t; }
  update(dt) {
    const v = this.v; if (this.done || !v || !v.actor) return; if (v.driver && v.driver === (this.game.player?.actor || 1)) return;
    if (v.hp <= 0 || v.destroyed || v.actor.alive === false) { this.done = true; return; }
    const p = v.actor.pos; let tx, tz;
    if (this.paused > 0) { this.paused -= dt; v.setControls?.({ throttle: 0, brake: 1, steer: 0, handbrake: true }); return; }
    if (this.target) { const q = this.target(); if (!q) { v.setControls?.({ throttle: 0, brake: 1, steer: 0 }); return; } tx = q.x; tz = q.z; }
    else {
      const P = this.path; if (!P?.length) { this.done = true; return; }
      while (Math.hypot(P[this.i].x - p.x, P[this.i].z - p.z) < this.lookahead) { this.i++; if (this.i >= P.length) { if (this.loop) this.i = 0; else { this.done = true; v.setControls?.({ throttle: 0, brake: 1, steer: 0, handbrake: true }); this.onEnd?.(); return; } } if (this.loop && P.length < 2) break; }
      tx = P[this.i].x; tz = P[this.i].z;
    }
    const h = v.heading ?? v.actor.heading ?? 0, want = Math.atan2(tx - p.x, tz - p.z), d = angDiff(want, h), sp = v.speed || 0;
    let top = this.speed; if (this.rubber) top *= this.rubber();
    top *= clamp(1.25 - Math.abs(d) * 1.1, 0.35, 1);
    if (Math.abs(sp) < 0.5) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 2.5 && this.rev <= 0) { this.rev = 1.4; this.fails = (this.fails || 0) + 1; this.stuck = 0; if (this.fails > 3) { this.fails = 0; this._unstick(tx, tz); } }
    // steer: 正 = 右。前方(sin h,cos h)で d>0 は左向き(+X側)なので符号を反転
    let steer = clamp(-d * 1.9, -1, 1), thr = 0, brake = 0;
    if (this.rev > 0) { this.rev -= dt; v.setControls?.({ throttle: -1, brake: 0, steer: -steer, handbrake: false }); return; }
    if (sp < top) thr = clamp((top - sp) * 0.6, 0.15, 1); else if (sp > top + 1.5) brake = clamp((sp - top) * 0.25, 0, 1);
    v.setControls?.({ throttle: thr, brake, steer, handbrake: false });
  }
  _unstick(tx, tz) {
    const v = this.v, y = (this.game.world?.heightAt?.(tx, tz) ?? 0) + 0.8, h = Math.atan2(tx - v.actor.pos.x, tz - v.actor.pos.z);
    if (v.teleport) v.teleport(tx, tz, h);
    else if (v.body?.setTranslation) { v.body.setTranslation({ x: tx, y, z: tz }, true); v.body.setLinvel?.({ x: 0, y: 0, z: 0 }, true); v.body.setAngvel?.({ x: 0, y: 0, z: 0 }, true); v.body.setRotation?.({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); }
  }
}
