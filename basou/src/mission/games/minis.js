// 遊びの本体。{start(o), update(dt)→結果|null, stop()} 。計算は core.js、見た目と操作だけここ。
import * as THREE from 'three';
import { newRace, stepRace, oddsFor, trackLen, trackProject, RACE_DT, newBalls, strike, stepBalls, moving, aimFor, MAXV, chartNotes, judge, rhythmScore, pickFish, stepFight } from './core.js';
import { trackPoint } from '../../world/geom.js';
import { resolvePos, groundY, hyp, clamp } from '../util.js';
import { makeProp } from '../phantom.js';
const _v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
/** 十字入力の「押した瞬間」。仮想パッドでも効く */
class Pad { constructor(g) { this.g = g; this.x = this.y = 0; } poll() { const x = this.g.input.axis('moveX'), y = this.g.input.axis('moveY'), out = []; const s = (v) => (v > 0.5 ? 1 : v < -0.5 ? -1 : 0); const a = s(x), b = s(y); if (a && a !== this.x) out.push(a > 0 ? 'R' : 'L'); if (b && b !== this.y) out.push(b > 0 ? 'U' : 'D'); this.x = a; this.y = b; return out; } }
const act = (g, k = 'pressed') => g.input[k]('attack') || g.input[k]('interact') || g.input[k]('jump');
const freeze = (g, on) => { g.player?.setControl?.(!on); if (g.interact) g.interact.suspended = on; if (on) g.ui?.prompt?.(null); };

// ======== 草競馬 ========
export class HorseRace {
  constructor(g, A) { this.g = g; this.A = A; this.D = g.data.activities.race; this.tr = g.data.world?.racetrack || { cx: 262, cz: 165, r: 36, straight: 48, width: 13 }; this.L = trackLen(this.tr); this.s0 = trackProject(this.tr, this.tr.finish?.x ?? 298, this.tr.finish?.z ?? 160).s; this.cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34, cut: true }; }
  odds() { const k = this.g.sky?.day ?? 1; if (this.ok !== k + '/' + (this.g.economy?.stats.bets || 0)) { this.ok = k + '/' + (this.g.economy?.stats.bets || 0); this.rng = this.g.rng.stream('race'); this.H = this.D.horses.map((h) => ({ ...h, ability: clamp(h.ability + (this.rng.next() - 0.5) * 0.3, 0.05, 1) })); this.od = oddsFor(this.H, this.L, this.rng, { takeout: this.D.takeout }); } return this.od; }
  /** o: {ride, horse, stake, rig, need} */
  start(o) {
    const g = this.g; this.o = o; this.odds(); this.t = 0; this.acc = 0; this.phase = 'go'; this.cd = 3.4; this.ents = []; this.race = newRace(this.H, this.rng, { rig: o.rig ? o.horse : -1, scale: o.ride ? 0.94 : 1 }); this.big = -1; this.pl = null;
    const low = g.settings?.quality === 'low';
    for (const r of this.race.R) {
      if (o.ride && r.i === o.horse) continue; const p = this.at(0, r.lane), v = g.vehicles?.spawn?.('horse', { x: p.x, z: p.z, heading: p.heading, color: r.h.color, persistent: true, locked: true }) || null; const e = { r, v, o: null, npc: null }; if (v) { v.noEnter = true; v.setRail?.({ speed: 0, heading: p.heading }); } else e.o = makeProp(g, 'horse', { x: p.x, z: p.z, y: groundY(g, p.x, p.z), heading: p.heading }, { scale: 3 });
      if (v && !low) { try { const n = g.npcs?.spawn?.('jockey', { x: p.x, z: p.z, heading: p.heading, name: r.h.name + 'の騎手', seed: 900 + r.i, behavior: 'script', persistent: true, vehicle: v }); if (n) { e.npc = n; if (!v.driver) v.enter?.(n, 0); } } catch { /* 裸馬で走る */ } }
      this.ents.push(e);
    }
    if (o.ride) {
      const me = this.race.R[o.horse], p = this.at(0, me.lane), v = g.vehicles?.spawn?.('horse', { x: p.x, z: p.z, heading: p.heading, color: me.h.color, persistent: true }); this.mine = v; this.skip = !v; if (g.player?.vehicle) g.player.vehicle.exit?.(g.player, { silent: true }); g.player?.teleport?.(p.x + 1.4, p.z, p.heading); if (v) { if (g.player?.enterVehicle) g.player.enterVehicle(v, true); else v.enter?.(g.player, 0); } g.cam?.snap?.(p.heading); this.pl = { s: 0, last: this.s0, fin: 0, off: 0 }; me.player = true;
    } else { if (o.watch !== false) this.watch = true; }
    freeze(g, true); g.audio?.play?.('j_fanfare'); if (!o.runner) g.audio?.music?.('race');
    if (this.watch) this._cam(true); return true;
  }
  at(s, lane) { return trackPoint(this.tr, this.s0 + s / this.L, lane); }
  _cam(cut) { const g = this.g; if (!g.cam?.setCinematic) return; const f = this.o.horse != null && this.o.horse >= 0 ? this.race.R[this.o.horse] : this.race.R[0], a = this.at(f.s + 3, f.lane), y = groundY(g, a.x, a.z); this.cam.look.set(a.x, y + 1.3, a.z); const q = (f.s / this.L) % 1; let k = q < 0.03 ? 0 : q < 0.2 ? 1 : q < 0.45 ? 2 : q < 0.62 ? 3 : q < 0.84 ? 4 : 5; if (f.fin) k = 5; const b = this.at(f.s + 9, 9.5), I = this.at(f.s + 5, -9); if (k === 0) this.cam.pos.set(this.tr.cx + this.tr.r + 10, y + 2.2, (this.tr.finish?.z ?? 160) - 10); else if (k === 1 || k === 4) this.cam.pos.set(I.x, groundY(g, I.x, I.z) + 2, I.z); else if (k === 2 || k === 3) this.cam.pos.set(b.x, groundY(g, b.x, b.z) + 2.4, b.z); else this.cam.pos.set(this.tr.cx + this.tr.r + 9.5, y + 2.6, (this.tr.finish?.z ?? 160) - 9); this.cam.cut = cut || k !== this.ck; this.cam.fov = k === 5 ? 42 : k === 1 ? 52 : 40; this.ck = k; g.cam.setCinematic(this.cam); }
  _place(e, al, dt) {
    const g = this.g, r = e.r, s = r.ps + (r.s - r.ps) * al, p = this.at(s, r.lane), v = e.v; if (!v) { e.o?.object.position.set(p.x, groundY(g, p.x, p.z), p.z); if (e.o) e.o.object.rotation.y = p.heading; return; }
    const c = v.actor.pos, T = this.at(s + 4, r.lane), fx = Math.sin(p.heading), fz = Math.cos(p.heading), err = (p.x - c.x) * fx + (p.z - c.z) * fz; if (Math.hypot(p.x - c.x, p.z - c.z) > 9 && v.teleport) v.teleport(p.x, p.z, p.heading); const rl = v.rail || {}; rl.heading = Math.atan2(T.x - c.x, T.z - c.z); rl.speed = Math.max(0, r.v + clamp(err * 1.6, -4, 4)); rl.path = null; if (!v.rail) v.setRail?.(rl); void dt;
  }
  update(dt) {
    const g = this.g, ra = this.race; if (this.skip) { this.skip = false; return { win: true, place: 1, skipped: true, order: [] }; } if (this.phase === 'go') { this.cd -= dt; const n = Math.ceil(this.cd - 0.4); if (n !== this.big && n >= 0 && n < 4) { this.big = n; g.ui?.bigText?.(n ? String(n) : '各馬一斉に!'); g.audio?.play?.(n ? 'count' : 'start'); } if (this.cd <= 0.4) { this.phase = 'run'; if (this.pl) g.player?.setControl?.(true); } if (this.watch) this._cam(); return null; }
    this.acc += dt; while (this.acc >= RACE_DT) { this.acc -= RACE_DT; const keep = this.pl ? ra.R[this.o.horse] : null; if (keep) { keep.fin = keep.fin || 1e-9; } stepRace(ra, this.L, this.rng); if (keep) { keep.pend = false; if (keep.fin === 1e-9) keep.fin = 0; keep.ps = keep.s = this.pl.s; } }
    for (const e of this.ents) this._place(e, this.acc / RACE_DT, dt);
    if (this.pl) { const p = g.player?.actor?.pos, P = this.pl, q = p && trackProject(this.tr, p.x, p.z), me = ra.R[this.o.horse]; if (q) { let d = q.s - P.last; if (d > 0.5) d -= 1; if (d < -0.5) d += 1; if (Math.abs(d) < 0.08 && Math.abs(q.off) < this.tr.width / 2 + 5) P.s = Math.max(-20, P.s + d * this.L); if (Math.abs(d) < 0.08 || Math.abs(q.off) < this.tr.width) P.last = q.s; if (Math.abs(q.off) > this.tr.width / 2 + 5 && !this.warn) { this.warn = 1; g.ui?.help?.('コースの中を走らないと距離にならない', 4); } if (P.s >= this.L && !P.fin) { P.fin = ra.t; me.place = ++ra.done; me.fin = ra.t; g.audio?.play?.('cheer'); } } }
    this.t += dt; const ord = [...ra.R].sort((a, b) => (a.place || 99) - (b.place || 99) || b.s - a.s); if ((this.bt = (this.bt || 0) - dt) <= 0) { this.bt = 0.25; this.A.hud.board(`残り ${Math.max(0, Math.round(this.L - ord[0].s))}m`, ord.map((r, i) => ({ a: i + 1, b: r.i === this.o.horse && this.pl ? '鬼塚ウメ' : r.h.name, c: r.eat ? '食事中' : r.fin ? r.place + '着' : '', color: r.h.cap, me: r.i === this.o.horse }))); }
    if (this.watch) this._cam(); if (this.watch && this.t > 1.5 && act(g) && !this.o.rig) { while (ra.done < ra.R.length && ra.t < 120) stepRace(ra, this.L, this.rng); }
    const me = ra.R[this.o.horse]; const all = ra.done >= ra.R.length - (this.o.rig ? 1 : 0); if (this.end == null && ((this.pl ? me.place || ra.done >= Math.max(this.o.need || 3, 3) && !me.place : all) || ra.t > 90)) this.end = 2.6; if (this.end != null && (this.end -= dt) <= 0) { const place = me?.place || ra.R.length; return { place, win: this.o.ride ? place <= (this.o.need || 3) && !!me.place : place === 1, order: ord.map((r) => r.i), odds: this.od[this.o.horse]?.odds }; } return null;
  }
  stop() { const g = this.g; for (const e of this.ents || []) { if (e.npc) g.npcs?.despawn?.(e.npc); if (e.v) g.vehicles?.despawn?.(e.v); e.o?.remove(); } this.ents = []; if (this.watch) g.cam?.setCinematic?.(null); this.watch = false; this.end = null; if (this.mine) { if (g.player?.vehicle === this.mine) this.mine.exit?.(g.player, { silent: true }); g.vehicles?.despawn?.(this.mine); this.mine = null; } this.warn = 0; this.ck = -1; freeze(g, false); if (!this.o?.runner) g.audio?.music?.(null); this.A.hud.board(null); }
}

// ======== ゲートボール ========
export class Gateball {
  constructor(g, A) { this.g = g; this.A = A; this.cfg = g.data.activities.gateball; }
  start(o) {
    const g = this.g, c = this.cfg; this.o = o; this.rng = g.rng.stream('gateball'); this.balls = newBalls(c); this.turn = 0; this.maxT = o.turns || 7; this.who = 0; this.ph = 'aim'; this.pw = 0; this.pd = 1; this.w = 0; this.ang = Math.atan2(c.gates[0].x - this.balls[0].x, c.gates[0].z - this.balls[0].z); this.y0 = groundY(g, c.x, c.z);
    const mk = (geo, col) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 })); m.castShadow = true; g.scene.add(m); return m; }; const R = 0.1; this.sp = new THREE.SphereGeometry(R, 24, 16); this.m = [mk(this.sp, 0xc8261c), mk(this.sp, 0xf2f1ea)];
    this.pole = mk(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 10), 0xd9b23c); this.pole.position.set(c.pole.x, groundY(g, c.pole.x, c.pole.z) + 0.55, c.pole.z);
    this.gates = c.gates.map((q, i) => { const G = new THREE.Group(), mt = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.4, metalness: 0.3 }), w = c.width / 2; const bar = (x, y, sx, sy) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.035), mt); b.position.set(x, y, 0); b.castShadow = true; G.add(b); }; bar(-w, 0.26, 0.035, 0.52); bar(w, 0.26, 0.035, 0.52); bar(0, 0.52, c.width + 0.035, 0.035); const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: numTex(i + 1), side: THREE.DoubleSide })); pl.position.set(0, 0.72, 0); G.add(pl); G.position.set(q.x, groundY(g, q.x, q.z), q.z); G.rotation.y = q.ry; g.scene.add(G); return G; });
    const ar = new THREE.Shape(); ar.moveTo(-0.035, 0); ar.lineTo(0.035, 0); ar.lineTo(0.035, 1); ar.lineTo(0.12, 1); ar.lineTo(0, 1.25); ar.lineTo(-0.12, 1); ar.lineTo(-0.035, 1); const ag = new THREE.ShapeGeometry(ar); ag.rotateX(Math.PI / 2); this.arrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); g.scene.add(this.arrow);
    this.cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 48, cut: true }; freeze(g, true); if (g.player?.vehicle) g.player.vehicle.exit?.(g.player, { silent: true }); this._stand(); g.ui?.help?.('左右で狙い、攻撃を長押しで力をためて離す。門1点、杭で上がり2点。', 7); this._board(); return true;
  }
  _stand() { const g = this.g, b = this.balls[0], x = b.x - Math.sin(this.ang) * 0.55 - Math.cos(this.ang) * 0.35, z = b.z - Math.cos(this.ang) * 0.55 + Math.sin(this.ang) * 0.35; g.player?.teleport?.(x, z, this.ang); }
  _board() { const b = this.balls, r = this.o.rival || '田所会長'; this.A.hud.board(`ゲートボール　${Math.min(this.turn + 1, this.maxT)}/${this.maxT}打`, [{ a: '赤', b: '鬼塚ウメ', c: `${b[0].pts}点`, color: '#c8261c', me: this.who === 0 }, { a: '白', b: r, c: `${b[1].pts}点`, color: '#f2f1ea', me: this.who === 1 }]); }
  update(dt) {
    const g = this.g, b = this.balls[this.who], I = g.input;
    if (this.ph === 'aim') {
      if (b.out) { this._next(); return this.ph === 'end' ? null : null; }
      if (this.who === 0) {
        const ax = I.axis('moveX'); this.ang -= ax * dt * (I.down('sprint') ? 0.35 : 1.1); const nudge = Math.abs(ax) > 0.1; if (this.auto) { const a = aimFor(b, this.cfg, null, 1); this.ang = a.ang; this._shoot(a.v); return null; }
        if (I.down('attack') || I.down('interact') || I.down('jump')) { this.pw = clamp(this.pw + this.pd * dt * 0.75, 0, 1); if (this.pw >= 1) this.pd = -1; if (this.pw <= 0) this.pd = 1; this.ch = true; } else if (this.ch) { this.ch = false; if (this.pw > 0.04) { this._shoot(this.pw ** 0.75 * MAXV); return null; } }
        this.A.hud.gauge(this.ch ? '離して打つ' : '長押しで力をためる', this.pw); if (nudge && !this.ch) this.st = 0.12; if (this.st > 0 && (this.st -= dt) <= 0) this._stand();
      } else { this.w += dt; if (this.w > 1.1) { const a = aimFor(b, this.cfg, this.rng, this.o.level ?? 0.5); this._shoot(a.v, a.ang); return null; } }
    } else if (this.ph === 'roll') {
      for (const e of stepBalls(this.balls, this.cfg, dt, this.who)) { if (e.type === 'gate') { g.ui?.bigText?.(`第${e.n}門`); g.audio?.play?.('checkpoint'); if (e.ball === this.who) this.extra = true; } if (e.type === 'pole') { g.ui?.bigText?.('上がり!'); g.audio?.play?.('cheer'); } if (e.type === 'spark') { g.audio?.play?.('ball_hit'); g.fx?.burst?.('spark', this.m[0].position, { scale: 0.4 }); if (!this.sparked) { this.sparked = this.extra = true; g.ui?.toast?.('火花打ち!', 'star'); } } }
      this.rt += dt; if (!moving(this.balls) || this.rt > 12) this._next();
    } else if (this.ph === 'end') { this.w += dt; if (this.w > 2.2) { const [a, r] = this.balls; const tie = a.pts === r.pts; return { win: a.pts >= r.pts, tie, me: a.pts, rival: r.pts, all: a.out, reason: `${a.pts}対${r.pts}で負けた` }; } }
    this._draw(dt); return null;
  }
  _shoot(v, ang = this.ang) { const g = this.g; strike(this.balls[this.who], ang, v); this.ph = 'roll'; this.rt = 0; this.extra = this.sparked = false; this.pw = 0; this.pd = 1; this.A.hud.gauge(null); g.audio?.play?.('ball_hit', { vol: 0.4 + v / MAXV * 0.6 }); if (this.who === 0) g.player?.character?.oneShot?.('swing', {}); }
  _next() {
    this.w = 0; const over = this.balls.every((b) => b.out); if (this.extra && !this.balls[this.who].out && !over) { this.extra = false; this.g.ui?.toast?.('続けて打てる', 'star'); } else { this.extra = false; if (this.who === 1) { this.turn++; this.who = 0; } else this.who = 1; }
    if (over || this.turn >= this.maxT) { this.ph = 'end'; const [a, r] = this.balls; this.g.ui?.bigText?.(a.pts > r.pts ? '勝ち!' : a.pts === r.pts ? '同点は年長者の勝ち' : '負け'); this._board(); return; } this.ph = 'aim'; this._board();
    if (this.who === 0 && !this.balls[0].out) { const t = aimFor(this.balls[0], this.cfg, null, 1); this.ang = t.ang + (this.rng.next() - 0.5) * 0.5; this._stand(); this.cam.cut = true; }
  }
  _draw(dt) {
    const g = this.g; this.balls.forEach((b, i) => { const m = this.m[i], y = groundY(g, b.x, b.z) + 0.1; const v = Math.hypot(b.vx, b.vz); if (v > 0.01) m.rotateOnWorldAxis(_v.set(b.vz / v, 0, -b.vx / v), v * dt / 0.1); m.position.set(b.x, y, b.z); });
    const b = this.balls[this.who]; this.arrow.visible = this.ph === 'aim' && this.who === 0; if (this.arrow.visible) { this.arrow.position.set(b.x, this.m[0].position.y - 0.06, b.z); this.arrow.rotation.y = this.ang; const s = 1 + this.pw * 2.4; this.arrow.scale.set(1, 1, s); }
    if (g.cam?.setCinematic) { const a = this.who === 0 ? this.ang : Math.atan2(b.vx || (this.cfg.x - b.x), b.vz || (this.cfg.z - b.z)); if (this.ph === 'aim') { this.cam.pos.set(b.x - Math.sin(a) * 3.1 + Math.cos(a) * 0.75, groundY(g, b.x, b.z) + 1.75, b.z - Math.cos(a) * 3.1 - Math.sin(a) * 0.75); this.cam.look.set(b.x + Math.sin(a) * 3.2, this.y0 + 0.25, b.z + Math.cos(a) * 3.2); } else { this.cam.look.set(b.x, this.y0 + 0.2, b.z); } g.cam.setCinematic(this.cam); this.cam.cut = false; }
  }
  stop() { const g = this.g; for (const o of [...(this.m || []), this.pole, this.arrow, ...(this.gates || [])]) { if (!o) continue; g.scene.remove(o); o.traverse((x) => { x.geometry?.dispose(); if (x.material?.map) x.material.map.dispose(); x.material?.dispose(); }); } this.m = this.gates = this.pole = this.arrow = null; g.cam?.setCinematic?.(null); this.A.hud.gauge(null); this.A.hud.board(null); this.ch = false; freeze(g, false); }
}
function numTex(n) { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#f4f1e4'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#b3261d'; x.lineWidth = 5; x.strokeRect(3, 3, 58, 58); x.fillStyle = '#1c1c1c'; x.font = '900 46px "Noto Sans JP",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 32, 35); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ======== 体操・音頭 ========
export class Rhythm {
  constructor(g, A) { this.g = g; this.A = A; }
  start(o) {
    const g = this.g; this.o = o; this.song = g.data.activities.songs[o.song || 'taiso1']; Object.assign(this, chartNotes(this.song)); this.t = 0; this.combo = this.maxCombo = 0; this.jd = ''; this.pad = new Pad(g); this.pad.poll(); this.bi = 0; this.tapQ = []; if (o.at) { const q = resolvePos(g, o.at, o.runner?.ents); if (g.player?.vehicle) g.player.vehicle.exit?.(g.player, { silent: true }); g.player?.teleport?.(q.x, q.z, q.heading); g.cam?.snap?.(q.heading + Math.PI); }
    freeze(g, true); g.player?.character?.play?.(this.song.anim, { loop: true, speed: this.song.bpm / 112 }); g.audio?.music?.(this.song.anim === 'dance' ? 'bon' : 'taiso'); this.A.hud.rhythm(this.song.title, this.notes, (k) => this.tapQ.push(k)); this.cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 44, cut: true }; return true;
  }
  hit(k) { const r = judge(this.notes, k, this.t), g = this.g; if (r) { this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); this.jd = r.text; g.audio?.play?.(r.gain === 1 ? 'taiko' : 'hyoshigi', { vol: 0.5 }); if (r.gain === 1 && this.combo % 8 === 0) g.fx?.burst?.('star', g.player?.actor?.pos, { scale: 0.7 }); } else { this.combo = 0; this.jd = 'ちがう'; } this.jt = 0.5; }
  update(dt) {
    const g = this.g; this.t += dt; const nx = this.lead + this.bi * this.beat; if (this.t >= nx) { this.bi++; if (this.bi > 0 && this.t < this.end - 1) g.audio?.play?.('hyoshigi', { vol: 0.16 }); }
    if (this.auto) { for (const n of this.notes) if (!n.hit && Math.abs(n.t - this.t) <= dt) this.hit(n.k); } else { for (const k of this.pad.poll()) this.hit(k); for (const k of this.tapQ) this.hit(k); this.tapQ.length = 0; }
    for (const n of this.notes) if (!n.hit && this.t - n.t > 0.22) { n.hit = -1; this.combo = 0; this.jd = '……'; this.jt = 0.4; } if ((this.jt -= dt) <= 0) this.jd = '';
    const sc = rhythmScore(this.notes), mv = this.song.moves[Math.min(this.song.moves.length - 1, Math.floor((this.t - this.lead) / (this.end - this.lead) * this.song.moves.length))] || '用意'; this.A.hud.rhythmTick(this.notes, this.t, sc, this.combo, this.t < this.lead ? '用意' : mv, this.jd);
    if (g.cam?.setCinematic && g.player?.actor) { const p = g.player.actor.pos, h = g.player.actor.heading, a = h + Math.sin(this.t * 0.14) * 0.7; this.cam.pos.set(p.x + Math.sin(a) * 4.1, p.y + 1.5, p.z + Math.cos(a) * 4.1); this.cam.look.set(p.x, p.y + 0.72, p.z); g.cam.setCinematic(this.cam); this.cam.cut = false; }
    if (this.t >= this.end) return { score: sc, combo: this.maxCombo, win: sc >= (this.o.need || 0), reason: this.o.loseText ? `${this.o.loseText}（${sc.toLocaleString('ja-JP')}点）` : undefined }; return null;
  }
  stop() { const g = this.g; this.A.hud.clearRhythm(); g.cam?.setCinematic?.(null); g.audio?.music?.(this.o?.runner?.def?.music || null); g.player?.character?.play?.('idle', {}); freeze(g, false); }
}

// ======== 釣り ========
export class Fishing {
  constructor(g, A) { this.g = g; this.A = A; }
  start(o) {
    const g = this.g; this.o = o; this.rng = g.rng.stream('fish'); this.ph = 'cast'; this.t = 0; this.wait = 1.8 + this.rng.next() * 6; const p = g.player?.actor?.pos || { x: 0, y: 0, z: 0 }; let best = null; for (let k = 0; k < 16; k++) for (const d of [5, 7, 9]) { const a = k / 16 * Math.PI * 2, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, w = g.world?.waterHeightAt?.(x, z); if (w != null && (!best || d === 7 && best.d !== 7)) best = { x, z, y: w, a, d }; }
    this.f = best || { x: p.x + 5, z: p.z, y: p.y - 1, a: Math.PI / 2 }; if (g.player?.vehicle) g.player.vehicle.exit?.(g.player, { silent: true }); g.player?.teleport?.(p.x, p.z, this.f.a); freeze(g, true); g.player?.character?.play?.('fish', { loop: true }); g.player?.character?.oneShot?.('swing2h', {});
    const mt = new THREE.MeshStandardMaterial({ color: 0x5d4425, roughness: 0.6 }); const rg = new THREE.CylinderGeometry(0.004, 0.014, 3, 6); rg.translate(0, 1.5, 0); this.rod = new THREE.Mesh(rg, mt); this.rod.castShadow = true; g.scene.add(this.rod); this.bob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe0452c, roughness: 0.4 })); g.scene.add(this.bob); this.line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3)), new THREE.LineBasicMaterial({ color: 0xf2f2ee, transparent: true, opacity: 0.7 })); this.line.frustumCulled = false; g.scene.add(this.line); g.ui?.help?.('浮きが沈んだら押す。長押しで巻き、離して糸をゆるめる。', 6); return true;
  }
  update(dt) {
    const g = this.g; this.t += dt; const wy = g.world?.waterHeightAt?.(this.f.x, this.f.z); if (wy != null) this.f.y = wy; let dip = Math.sin(this.t * 2.2) * 0.015; const P = act(g), D = act(g, 'down');
    if (this.ph === 'cast') { if (this.t > 1) { this.ph = 'wait'; this.t = 0; g.audio?.play?.('splash', { vol: 0.3 }); g.fx?.burst?.('water', this.f, { scale: 0.3 }); } } else if (this.ph === 'wait') {
      if (P) { this.early = (this.early || 0) + 1; this.wait += 1.5; g.ui?.toast?.('まだだ', 'warn'); } if (this.t > this.wait) { this.ph = 'bite'; this.t = 0; g.audio?.play?.('splash', { vol: 0.5 }); g.fx?.burst?.('water', this.f, { scale: 0.5 }); g.ui?.bigText?.('来た!'); }
    } else if (this.ph === 'bite') { dip = -0.14; if (P || this.auto) { this.ph = 'fight'; this.t = 0; this.fish = pickFish(this.g.data.activities.fishing.table, this.rng, this.o.rare); this.st = { power: this.fish.power }; } else if (this.t > 1.25) { return { win: false, msg: '逃げられた。向こうのほうが年上だった。' }; } } else if (this.ph === 'fight') {
      dip = -0.08 + Math.sin(this.t * 14) * 0.05; const r = stepFight(this.st, this.auto ? this.st.tension < 0.62 || this.st.tension == null : D, dt, this.rng); this.A.hud.gauge(`糸の張り（引き寄せ ${Math.round(this.st.prog * 100)}%）`, this.st.tension, [0.35, 0.85]); if (r === 'catch') return { win: true, fish: this.fish.id }; if (r) return { win: false, msg: r === 'snap' ? '糸が切れた。意地は切れていない。' : '針を外して帰っていった。' };
    }
    const c = g.player?.actor?.pos; if (c) { const hx = c.x + Math.sin(this.f.a) * 0.35, hz = c.z + Math.cos(this.f.a) * 0.35, hy = c.y + 1, lean = this.ph === 'fight' ? 0.75 : 1.05; _v.set(Math.sin(this.f.a) * Math.sin(lean), Math.cos(lean), Math.cos(this.f.a) * Math.sin(lean)); this.rod.position.set(hx, hy, hz); this.rod.quaternion.setFromUnitVectors(Y, _v); const k = this.ph === 'cast' ? Math.min(1, this.t) : 1, near = this.ph === 'fight' ? 1 - (this.st.prog || 0) * 0.6 : 1, bx = c.x + (this.f.x - c.x) * k * near, bz = c.z + (this.f.z - c.z) * k * near, by = this.ph === 'cast' ? hy + 2 - k * (hy + 2 - this.f.y) : this.f.y + dip; this.bob.position.set(bx, by, bz); const tx = hx + _v.x * 3, ty = hy + _v.y * 3, tz = hz + _v.z * 3, A = this.line.geometry.attributes.position; for (let i = 0; i < 8; i++) { const q = i / 7; A.setXYZ(i, tx + (bx - tx) * q, ty + (by - ty) * q - Math.sin(q * Math.PI) * 0.35, tz + (bz - tz) * q); } A.needsUpdate = true; }
    return null;
  }
  stop() { const g = this.g; for (const o of [this.rod, this.bob, this.line]) if (o) { g.scene.remove(o); o.geometry.dispose(); o.material.dispose(); } this.rod = this.bob = this.line = null; this.A.hud.gauge(null); g.player?.character?.play?.('idle', {}); freeze(g, false); }
}

// ======== 大根抜き ========
export class Daikon {
  constructor(g, A) { this.g = g; this.A = A; }
  start(o) {
    const g = this.g, D = this.D = g.data.activities.daikon; this.o = o; this.t = 0; this.n = this.big = this.broke = 0; this.pw = 0; this.pd = 1; this.P = []; const hot = o.sec || D.sec; this.sec = hot;
    for (let i = 0; i < D.cols; i++) for (let j = 0; j < D.rows; j++) { const x = D.x + (i - (D.cols - 1) / 2) * D.dx, z = D.z + (j - (D.rows - 1) / 2) * D.dz; this.P.push({ x, z, m: makeProp(g, 'daikon_plant', { x, z, y: groundY(g, x, z), heading: i * 1.7 + j }, { scale: 1.6 }) }); }
    if (g.player?.vehicle) g.player.vehicle.exit?.(g.player, { silent: true }); g.player?.teleport?.(D.x, D.z - D.dz * 1.4, 0); if (g.interact) g.interact.suspended = true; g.ui?.prompt?.(null); g.ui?.help?.('葉のそばで長押し。緑のところで離すと、きれいに抜ける。', 7); return true;
  }
  update(dt) {
    const g = this.g; this.t += dt; g.ui?.timer?.(Math.max(0, this.sec - this.t)); for (const q of this.P) if (q.fly > 0) { q.fly -= dt; const o = q.m?.object; if (o) { o.position.y += dt * 1.5 * Math.max(0, q.fly - 0.25) * 3; o.rotation.x += dt * 1.2; } if (q.fly <= 0) q.m?.remove?.(); } if (this.auto && !this.ch) { const q = this.P.find((x) => !x.done); if (q) g.player?.teleport?.(q.x, q.z - 0.7, 0); } const p = g.player?.actor?.pos; let c = null, bd = 1.7; if (p) for (const q of this.P) { if (q.done) continue; const d = hyp(p.x, p.z, q.x, q.z); if (d < bd) { bd = d; c = q; } }
    const dn = g.input.down('interact') || this.auto; if (c && dn) { if (!this.ch) { this.ch = c; g.player?.setControl?.(false); g.player?.character?.play?.('pull', { loop: true }); } this.pw += dt * 0.95; this.A.hud.gauge('緑で離す', Math.min(1, this.pw), [0.58, 0.8]); if (this.pw > 1.02 || (this.auto && this.pw > 0.68)) this._pull(this.ch); } else if (this.ch) this._pull(this.ch); else this.A.hud.gauge(c ? '長押しで引く' : null, 0, [0.58, 0.8]);
    if (this.t >= this.sec || this.P.every((q) => q.done)) { const pay = (this.n + this.big) * this.D.pay; return { win: this.n >= (this.o.need || 1), n: this.n, big: this.big, broke: this.broke, pay }; } return null;
  }
  _pull(q) { const g = this.g, k = this.pw; this.pw = 0; this.ch = null; g.player?.setControl?.(true); g.player?.character?.play?.('idle', {}); this.A.hud.gauge(null); if (k < 0.12) return; q.done = true; if (k >= 0.12 && k <= 0.94) q.fly = 0.8; else q.m?.remove?.(); g.fx?.burst?.('mud', { x: q.x, y: groundY(g, q.x, q.z), z: q.z }, { scale: 0.7 }); g.audio?.play?.('pull'); if (k >= 0.58 && k <= 0.8) { this.n++; this.big++; g.ui?.toast?.('特大!', 'veg'); } else if (k > 0.94) { this.broke++; g.ui?.toast?.('折れた', 'warn'); } else { this.n++; g.ui?.toast?.('大根', 'veg'); } if (g.economy) g.economy.stats.daikon++; }
  stop() { const g = this.g; for (const q of this.P || []) if (!q.done || q.fly > 0) q.m?.remove?.(); this.P = []; this.ch = null; this.A.hud.gauge(null); g.ui?.timer?.(null); if (g.interact) g.interact.suspended = false; g.player?.setControl?.(true); }
}
export const MINIS = { horserace: HorseRace, gateball: Gateball, taiso: Rhythm, fishing: Fishing, daikon: Daikon };
