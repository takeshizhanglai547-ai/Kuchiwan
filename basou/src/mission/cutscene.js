// 会話劇の進行とカメラ割り。lines: [{who,text,sec?,shot?,anim?,face?}]
// shot: 'close'|'two'|'wide'|'over'|{from:<位置指定>,look:<位置指定>,to?:<位置指定>,fov}
import * as THREE from 'three';
import { readSec, resolvePos, playerPos, entPos, clamp } from './util.js';
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3();
/** 夜の会話で顔が沈まないよう、手前に置く小さな灯り。シェーダの作り直しを避けるため最初に一つだけ作って使い回す */
let key = null;
export function makeKeyLight(game) { if (key?.parent) key.removeFromParent(); key = null; if (!game.scene || game.settings?.quality === 'low') return; key = new THREE.PointLight(0xffe2bd, 0, 9, 1.6); key.name = 'cutscene_key'; game.scene.add(key); }
export class Cutscene {
  constructor(game) { this.game = game; this.active = false; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.fov = 40; this.to = new THREE.Vector3(); this.hasTo = false; this.cut = false; this._tap = () => { this.tap = true; }; }
  play(lines, { ents = null, onDone = null, camera = true } = {}) {
    if (this.active) this.end(true);
    const g = this.game; this.lines = (lines || []).filter((l) => l && (l.text || l.shot)); this.ents = ents; this.onDone = onDone; this.i = -1; this.t = 0; this.camera = camera; this.active = true; this.tap = false; this.faced = [];
    if (camera) { this.prevState = g.state; g.setState('cutscene'); g.player?.setControl?.(false); globalThis.addEventListener?.('pointerdown', this._tap); }
    if (!this.lines.length) { this.end(); return; } this._next();
  }
  who(name) {
    const g = this.game; if (!name) return null; if (name === 'ウメ') return g.player?.actor || null;
    if (this.ents) for (const arr of this.ents.values()) for (const e of arr) if (e?.name === name || e?.obj?.name === name) return e.actor || null;
    const n = g.npcs?.list?.find?.((q) => q.name === name); return n?.actor || null;
  }
  _char(a) { return a === this.game.player?.actor ? this.game.player?.character : a?.owner?.character || null; }
  _next() {
    const g = this.game; if (this.speaker) { this._char(this.speaker)?.setTalking?.(false); this.speaker = null; }
    this.i++; this.t = 0; const l = this.lines[this.i]; if (!l) { this.end(); return; }
    this.sec = l.sec ?? readSec(l.text || '…'); if (!l.text) this.sec = l.sec ?? 2;
    if (l.text) { g.ui?.subtitle?.(l.text, { who: l.who || '', sec: this.sec, priority: this.camera ? 10 : 4 }); g.audio?.voice?.(l.text, l.who || ''); }
    const a = this.who(l.who); this.speaker = a; const ch = this._char(a);
    if (ch) { ch.setTalking?.(true); ch.oneShot?.(l.anim || (this.i % 2 ? 'talk2' : 'talk'), { upper: true, fade: 0.25 }); if (l.face) ch.setExpression?.(l.face, 1); }
    if (this.camera) { this._faceEach(a); this._shot(l, a); g.ui?.help?.('', 0); }
    if (l.sfx) g.audio?.play?.(l.sfx); if (l.fx && a) g.fx?.burst?.(l.fx, a.pos, {});
  }
  /** 話す二人を向き合わせる。乗り物の上では向きを変えない */
  _faceEach(a) {
    const g = this.game, P = g.player, pl = P?.actor, b = a === pl ? this._partner(a) : a; if (!pl || !b) return; const dx = b.pos.x - pl.pos.x, dz = b.pos.z - pl.pos.z; if (dx * dx + dz * dz > 100 || dx * dx + dz * dz < 0.04) return;
    if (!P.vehicle) { if ('heading' in P) P.heading = Math.atan2(dx, dz); pl.heading = Math.atan2(dx, dz); } if (b.owner?.face && !b.owner.vehicle) { b.owner.face(pl); if (!this.faced.includes(b.owner)) this.faced.push(b.owner); }
  }
  _partner(a) {
    const g = this.game, pl = g.player?.actor; if (a && a !== pl) return pl;
    let best = null, bd = 100; const p = pl?.pos; if (!p) return null;
    if (this.ents) for (const arr of this.ents.values()) for (const e of arr) { if (e?.kind !== 'npc' || !e.actor) continue; const d = e.actor.pos.distanceTo?.(p) ?? 99; if (d < bd) { bd = d; best = e.actor; } }
    return bd < 14 ? best : null;
  }
  _shot(l, a) {
    const g = this.game; this.hasTo = false; let k = l.shot; const pl = g.player?.actor;
    if (k && typeof k === 'object') {
      const f = resolvePos(g, k.from, this.ents), o = resolvePos(g, k.look, this.ents); if (!f || !o) { k = 'two'; } else {
        this.pos.set(f.x, f.y, f.z); this.look.set(o.x, o.y, o.z); this.fov = k.fov || 42; if (k.to) { const t = resolvePos(g, k.to, this.ents); if (t) { this.to.set(t.x, t.y, t.z); this.from = this.pos.clone(); this.hasTo = true; } } this.cut = true; return;
      }
    }
    const A = a || pl, B = this._partner(A); if (!A) return;
    const head = (x) => (x.height || 1.6) * 0.9; k = k || (B ? ['two', 'close', 'over', 'close'][this.i % 4] : this.i % 2 ? 'close' : 'wide');
    if (B) _d.set(A.pos.x - B.pos.x, 0, A.pos.z - B.pos.z); else _d.set(-Math.sin(A.heading || 0), 0, -Math.cos(A.heading || 0));
    if (_d.lengthSq() < 0.01) _d.set(0, 0, 1); _d.normalize(); const rx = _d.z, rz = -_d.x, s = this.i % 2 ? 1 : -1;   // _d: 聞き手→話し手
    if (k === 'close') { const D = A === pl && g.player?.vehicle ? 2.3 : 1.25, S = D > 2 ? 1.5 : 0.55; this.look.set(A.pos.x, A.pos.y + head(A), A.pos.z); this.pos.set(A.pos.x - _d.x * D + rx * S * s, A.pos.y + head(A) + 0.02 + (D > 2 ? 1.1 : 0), A.pos.z - _d.z * D + rz * S * s); this.fov = 34; }
    else if (k === 'over' && B) { this.look.set(A.pos.x, A.pos.y + head(A) - 0.08, A.pos.z); this.pos.set(B.pos.x - _d.x * 0.95 + rx * 0.62 * s, B.pos.y + head(B) + 0.18, B.pos.z - _d.z * 0.95 + rz * 0.62 * s); this.fov = 36; }
    else if (k === 'two' && B) { const D = Math.max(3, _d.set(A.pos.x - B.pos.x, 0, A.pos.z - B.pos.z).length() * 1.25 + 1.6); _d.normalize(); this.look.set((A.pos.x + B.pos.x) / 2, (A.pos.y + B.pos.y) / 2 + 1.1, (A.pos.z + B.pos.z) / 2); this.pos.set(this.look.x + rx * D, this.look.y + 0.45, this.look.z + rz * D); this.fov = 38; }
    else { this.look.set(A.pos.x, A.pos.y + 1, A.pos.z); this.pos.set(A.pos.x - _d.x * 4.2 + rx * 2.2, A.pos.y + 2.1, A.pos.z - _d.z * 4.2 + rz * 2.2); this.fov = 42; }
    this._clear(); this.cut = true;
  }
  /** 壁や地面にめり込まない位置まで寄せる。だめなら反対側 */
  _clear() {
    const g = this.game;
    const probe = () => { _a.copy(this.pos).sub(this.look); const L = _a.length(); if (L < 0.01) return 1; _a.multiplyScalar(1 / L); const h = g.physics?.raycast?.(this.look, _a, L, { groups: g.physics.G?.RAY_WORLD }); return h ? Math.max(0, h.dist - 0.2) / L : 1; };
    let k = probe(); if (k < 0.75) { _b.copy(this.pos); this.pos.set(2 * this.look.x - this.pos.x, this.pos.y, 2 * this.look.z - this.pos.z); const k2 = probe(); if (k2 <= k) this.pos.copy(_b); else k = k2; }
    if (k < 1) { _a.copy(this.pos).sub(this.look).multiplyScalar(Math.max(k, 0.25)); this.pos.copy(this.look).add(_a); }
    const y = (g.world?.heightAt?.(this.pos.x, this.pos.z) ?? -99) + 0.35; if (this.pos.y < y) this.pos.y = y;
  }
  skip() { if (this.active) this.end(); }
  update(dt) {
    if (!this.active) return; const g = this.game, i = g.input; this.t += dt;
    if (this.camera) {
      if ((this.helpT = (this.helpT || 0) - dt) < 0) { this.helpT = 0.25; g.ui?.help?.('', 0); }   // 場面の間は操作の助言を出さない
      if (this.hasTo) this.pos.lerpVectors(this.from, this.to, clamp(this.t / this.sec, 0, 1)); else this.pos.addScaledVector(_c.copy(this.look).sub(this.pos), dt * 0.012);
      const adv = this.t > 0.25 && (i?.pressed?.('interact') || i?.pressed?.('jump') || i?.pressed?.('attack') || i?.pressed?.('confirm') || this.tap); this.tap = false;
      if (i?.pressed?.('pause') || i?.pressed?.('cancel')) { this.end(); return; }
      if (adv) { this._next(); return; }
      if (this.speaker && this.speaker !== g.player?.actor) g.player?.character?.lookAt?.(_c.copy(this.speaker.pos).setY(this.speaker.pos.y + 1.4));
    }
    if (this.t >= this.sec) this._next();
  }
  /** カメラ系(order500)へ渡す。無ければ自分で当てる */
  applyCamera() {
    if (!this.active || !this.camera) return; const g = this.game;
    if (g.cam?.setCinematic) g.cam.setCinematic({ pos: this.pos, look: this.look, fov: this.fov, cut: this.cut });
    else { g.camera.position.copy(this.pos); g.camera.lookAt(this.look); if (g.camera.fov !== this.fov) { g.camera.fov = this.fov; g.camera.updateProjectionMatrix(); } }
    this.cut = false;
    if (key) { const k = clamp((0.42 - (g.sky?.daylight ?? 1)) / 0.35, 0, 1); _a.copy(this.pos).sub(this.look); const L = _a.length() || 1; key.position.copy(this.look).addScaledVector(_a, Math.min(1, 2.1 / L)); key.position.y += 0.85; key.intensity = 3.4 * k; }
  }
  end(silent = false) {
    if (!this.active) return; const g = this.game; this.active = false; if (this.speaker) { this._char(this.speaker)?.setTalking?.(false); this.speaker = null; }
    if (key && this.camera) key.intensity = 0; for (const n of this.faced) n.face?.(null); this.faced.length = 0;
    if (this.camera) {
      globalThis.removeEventListener?.('pointerdown', this._tap); g.cam?.setCinematic?.(null); g.player?.character?.lookAt?.(null); g.player?.setControl?.(true); if (g.state === 'cutscene') g.setState('play'); g.ui?.clearSubtitle?.();
    }
    const f = this.onDone; this.onDone = null; if (!silent) f?.();
  }
}
