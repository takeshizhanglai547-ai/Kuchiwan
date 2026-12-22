// 警察の部隊。wanted.js が使う。出動・追跡・体当たり・包囲・封鎖・投網・撤収。見える所には湧かない。
import * as THREE from 'three';
import { BEH } from './npc.js';
import { Track, offsetPolyline, wrapAngle } from './nav.js';
import { steerTo, railTo, offRail } from './driver.js';
import { RESPONSE } from './wanted_core.js';
import { netMesh } from './props.js';
import { heightAt } from '../player/util.js';
const V = THREE.Vector3, _a = new V(), P = {}, Q = {}, NOP = () => {}, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const VCAP = [0, 7, 15, 19, 21, 23];   // ★ごとの車の最高速(m/s)。★2までは軽トラで振り切れる

export class PoliceForce {
  constructor(game, wanted) { this.game = game; this.w = wanted; this.units = []; this.officers = []; this.t = 0; this.dirT = 0; this.nets = []; this.rng = game.rng.stream('police'); this.shoutT = 2; this.seq = 0; BEH.police = (n, dt, pl) => this.officer(n, dt, pl); this.slowT = 0; }
  reset() { this.units.length = 0; this.officers.length = 0; this.dirT = 0; for (const n of this.nets) n.mesh.removeFromParent(); this.nets.length = 0; this.slow(false); this.blockT = 0; this.scene = 0; }
  get L() { return this.game.npcs?.lines; }
  target() { return this.game.player?.actor; }
  count(type) { let n = 0; for (const u of this.units) if (u.type === type && u.state !== 'leave' && u.state !== 'dead') n++; return n; }

  // ---- 出動
  director(dt) {
    if ((this.dirT -= dt) > 0) return; const lv = this.w.level; if (!lv) { this.dirT = 0.5; return; } this.dirT = 1.1; const R = RESPONSE[lv], low = this.game.settings.quality === 'low';
    const cars = low ? Math.min(2, R.cars) : R.cars, vans = low ? Math.min(1, R.vans) : R.vans; let did = false;
    if (this.count('bike') < R.bike) did = this.spawnBike(); if (!did && this.count('car') < cars) did = this.spawnCar('car'); if (!did && this.count('van') < vans) did = this.spawnCar('van'); if (!did && this.count('block') < R.blocks && (this.blockT -= 1.1) <= 0) { did = this.spawnBlock('patrol'); this.blockT = did ? 14 : 2; } if (!did && this.count('busblock') < R.bus && lv >= 5) did = this.spawnBlock('bus');
    // 階級が下がった分は引き上げる
    for (const [k, m] of [['bike', R.bike], ['car', cars], ['van', vans], ['busblock', R.bus]]) { let n = this.count(k); for (const u of this.units) if (n > m && u.type === k && u.state !== 'leave') { u.state = 'leave'; n--; } }
  }
  roadSpot(r0, r1, big = false) {
    const g = this.game, N = g.npcs, c = this.w.core.last.known ? this.w.core.last : this.target().pos, p = this.target().pos; for (let i = 0; i < 14; i++) { const a = this.rng.next() * 6.283, r = this.rng.range(r0, r1), q = N.nav.nearest(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, P, (e) => e.width >= (big ? 4 : 3)); const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < r0 * 0.8 || d > r1 * 1.5) continue; if (!N.canAppear(q.x, q.z, r0 * 0.8)) continue; let ok = true; for (const v of g.vehicles?.list || []) if ((v.actor.pos.x - q.x) ** 2 + (v.actor.pos.z - q.z) ** 2 < 49) ok = false; if (!ok) continue; return q; } return null;
  }
  room(n = 1) { const g = this.game, l = g.vehicles?.list; if (!l) return false; if (l.length + n <= (g.traffic?.cap || 16)) return true; for (const k of g.traffic?.parked || []) if (k.v && !k.keep && !k.v.driver && !g.npcs.inView(k.v.actor.pos, 3)) { g.vehicles.despawn(k.v); k.v = null; return true; } for (const c of g.traffic?.cars || []) if (!c.fixed && !g.npcs.inView(c.v.actor.pos, 3)) { c.done = true; return false; } return l.length + n <= (g.traffic?.cap || 16) + 3; }
  crew(arch, u, x, z, i) { const g = this.game, V0 = arch === 'police' && i === 0 && u.type === 'bike' ? g.data.npcs?.villagers?.find((v) => v.id === 'makabe') : null; if (V0) { const old = g.npcs.list.find((n) => n.villager?.id === 'makabe'); if (old) { old.unit = u; old.persistent = true; old.setBehavior('police'); return old; } } const n = g.npcs.spawn(arch, { x, z, name: V0?.name || (arch === 'riot' ? '機動隊員' : '警官'), seed: V0 ? V0.seed : arch === 'riot' ? 40 + (i % 3) : 50 + (this.seq++ % 4), villagerData: V0 || null, behavior: 'police', persistent: true }); if (!n) return null; n.unit = u; n.setWeapon(arch === 'riot' ? (i % 4 === 3 ? null : 'shield') : 'baton'); if (arch === 'riot' && i % 4 === 3) { n.netter = true; n.hold('net'); } this.officers.push(n); return n; }
  spawnBike() {
    const g = this.game, q = this.roadSpot(45, 95); if (!q) return false; const u = { type: 'bike', state: 'chase', st: {}, crew: [], t: 0 }; const v = g.data.vehicles?.bicycle && this.room() ? g.vehicles.spawn('bicycle', { x: q.x, z: q.z, heading: q.heading, color: '#f1f3f2' }) : null; const n = this.crew('police', u, q.x, q.z, 0); if (!n) { if (v) g.vehicles.despawn(v); return false; } if (v) { if (n.vehicle) n.leaveVehicle(); if (n.actor.pos.distanceToSquared(v.actor.pos) < 900 || !g.npcs.inView(n.actor.pos)) n.enterVehicle(v, 0); else { g.vehicles.despawn(v); u.v = null; } if (n.vehicle === v) { u.v = v; v.unit = u; v.noTraffic = true; } } u.crew.push(n); this.units.push(u); return true;
  }
  spawnCar(type) {
    const g = this.game, van = type === 'van', q = this.roadSpot(70, 165, true); if (!q || !this.room()) return false; const pp = this.target().pos, h = Math.cos(q.heading - Math.atan2(pp.x - q.x, pp.z - q.z)) > 0 ? q.heading : q.heading + Math.PI, x = q.x, z = q.z; const v = g.vehicles?.spawn?.(van ? 'keivan' : 'patrol', { x, z, heading: h, color: van ? '#4a5a72' : '#ffffff' }); if (!v) { return this.spawnFoot(type, x, z); } const u = { type, state: 'chase', v, st: {}, crew: [], t: 0, role: this.units.length % 3, path: null, pT: 0 }; v.unit = u; v.siren?.(true); const n = van ? 4 : 2; for (let i = 0; i < n && g.npcs.list.length < g.npcs.cap + 2; i++) { const o = this.crew(van ? 'riot' : 'police', u, x, z, i); if (!o) break; o.enterVehicle(v, i); u.crew.push(o); } if (!u.crew.length) { g.vehicles.despawn(v); return false; } this.units.push(u); return true;
  }
  spawnFoot(type, x, z) { const u = { type, state: 'foot', st: {}, crew: [], t: 0 }; for (let i = 0; i < 2; i++) { const o = this.crew(type === 'van' ? 'riot' : 'police', u, x + i, z, i); if (o) u.crew.push(o); } if (!u.crew.length) return false; this.units.push(u); return true; }
  /** 進行方向の先を塞ぐ */
  spawnBlock(kind) {
    const g = this.game, N = g.npcs, a = this.target(), sp = Math.hypot(a.vel.x, a.vel.z), h = sp > 2 ? Math.atan2(a.vel.x, a.vel.z) : a.heading; if (!this.room() || !g.data.vehicles?.[kind]) return false;
    for (let i = 0; i < 8; i++) { const r = this.rng.range(85, 150), an = h + this.rng.sym(0.7), q = N.nav.nearest(a.pos.x + Math.sin(an) * r, a.pos.z + Math.cos(an) * r, P, (e) => e.width >= 4.4); const d = Math.hypot(q.x - a.pos.x, q.z - a.pos.z); if (d < 65 || d > 190 || !N.canAppear(q.x, q.z, 60)) continue; let ok = true; for (const v of g.vehicles.list) if (Math.hypot(v.actor.pos.x - q.x, v.actor.pos.z - q.z) < 9) ok = false; if (!ok) continue;
      const x = q.x, z = q.z, hd = q.heading, w = q.width, v = g.vehicles.spawn(kind, { x, z, heading: hd + Math.PI / 2 + (kind === 'bus' ? 0 : 0.25) }); if (!v) return false; const u = { type: kind === 'bus' ? 'busblock' : 'block', state: 'hold', v, st: {}, crew: [], t: 0, x, z, props: [] }; v.unit = u; v.siren?.(true); u.block = g.traffic?.blockade?.(x, z, 9); const nx = Math.cos(hd), nz = -Math.sin(hd), fx = Math.sin(hd), fz = Math.cos(hd), side = (a.pos.x - x) * fx + (a.pos.z - z) * fz > 0 ? 1 : -1;
      for (const s of [-1, 1]) { const bx = x + nx * s * (w / 2 + 0.2) * (kind === 'bus' ? 1.6 : 0.95) + fx * side * 3.4, bz = z + nz * s * (w / 2 + 0.2) * (kind === 'bus' ? 1.6 : 0.95) + fz * side * 3.4; const p = g.world?.addDynamicProp?.('barricade', { x: bx, y: heightAt(g, bx, bz), z: bz, ry: hd, dynamic: true, mass: 14 }); if (p) u.props.push(p); }
      for (let k = 0; k < 2; k++) { const s = k ? 1 : -1, o = this.crew(this.w.level >= 4 ? 'riot' : 'police', u, x + nx * s * 1.6 + fx * side * 2, z + nz * s * 1.6 + fz * side * 2, k); if (o) { o.actor.heading = hd + (side > 0 ? 0 : Math.PI); o.post = { x: o.actor.pos.x, z: o.actor.pos.z }; u.crew.push(o); } } this.units.push(u); return true; } return false;
  }
  removeUnit(u) { const g = this.game; u.state = 'dead'; u.block?.remove(); u.block = null; for (const p of u.props || []) p.remove?.(); if (u.props) u.props.length = 0; for (const n of u.crew) { n.unit = null; if (!n.gone) { if (n.soul) { n.persistent = false; n.setBehavior('routine'); } else g.npcs.despawn(n); } } if (u.v && !u.v.dead && u.v.driver?.kind !== 'player') { u.v.siren?.(false); g.vehicles.despawn(u.v); } const i = this.units.indexOf(u); if (i >= 0) this.units.splice(i, 1); }

  // ---- 毎tick
  update(dt) {
    this.t += dt; prune(this.officers); this.director(dt); const pl = this.game.player, a = pl?.actor; if (!a) return; this.updNets(dt); if (this.slowT > 0) { this.slowT -= dt * (this.game.input?.pressed?.('attack') || this.game.input?.pressed?.('jump') ? 14 : 1); if (this.slowT <= 0) this.slow(false); }
    for (let i = this.units.length - 1; i >= 0; i--) this.unit(this.units[i], dt, a, pl); if ((this.shoutT -= dt) <= 0) this.shout();
  }
  shout() { const lv = this.w.level; this.shoutT = this.rng.range(5.5, 9); if (!lv) return; const near = this.game.npcs.nearest(this.target().pos.x, this.target().pos.z, 45, (n) => n.police && !n.actor.down && n.unit); const u = near ? null : this.units.find((q) => q.crew[0] && !q.crew[0].gone && q.crew[0].d2 < 3600); const n = near || u?.crew[0]; if (!n) return; n.say(this.L.police(this.w.core.seen ? 'l' + lv : 'search'), 0, { far: 70 }); }
  unit(u, dt, a, pl) {
    u.t += dt; const g = this.game, v = u.v, lv = this.w.level; if (!lv && u.state !== 'leave') u.state = 'leave'; let alive = 0; for (const n of u.crew) if (!n.gone) alive++; if (!alive && u.type !== 'block' && u.type !== 'busblock') { this.releaseCar(u); this.removeUnit(u); return; }
    const pos = v && !v.dead ? v.actor.pos : u.crew.find((n) => !n.gone)?.actor.pos; if (!pos) { this.removeUnit(u); return; } const d = Math.hypot(pos.x - a.pos.x, pos.z - a.pos.z);
    if (v && (v.dead || v.wreck || v.driver?.kind === 'player')) { if (v.driver?.kind === 'player') v.siren?.(true); u.v = null; v.unit = null; u.state = lv ? 'foot' : 'leave'; return; }
    if (u.state === 'hold') { const beh = d > 60 && g.npcs.canAppear(pos.x, pos.z, 40); if (d > 230 || (beh && u.t > 40 && !(a.vel.x * (pos.x - a.pos.x) + a.vel.z * (pos.z - a.pos.z) > 0))) this.removeUnit(u); return; }
    if (u.state === 'leave') { this.leave(u, dt, d); return; }
    if (d > 260 && u.t > 12 && !g.npcs.inView(pos, 3)) { this.removeUnit(u); return; }
    if (!v) { u.state = 'foot'; return; } const drv = v.driver, sp = Math.hypot(a.vel.x, a.vel.z), seen = this.w.core.seen; const bike = u.type === 'bike';
    if (u.state === 'chase') {
      if (!drv) { u.state = 'foot'; return; }
      // 離されて画面外にいる車は、近くの道から合流し直す（追跡の圧を切らさない。見える所には出さない）
      u.lag = !bike && seen && pl.vehicle && d > 62 ? (u.lag || 0) + dt : 0; if (u.lag > 4.5 && g.npcs.canAppear(pos.x, pos.z, 40)) { u.lag = 1.5; const q = this.roadSpot(38, 80, true); if (q) { const x = q.x, z = q.z, h0 = q.heading, h = Math.cos(h0 - Math.atan2(a.pos.x - x, a.pos.z - z)) > 0 ? h0 : h0 + Math.PI; offRail(v); v.teleport(x, z, h); v.skipDv = Math.max(v.skipDv || 0, 3); u.path = null; u.pT = 0; u.st.stuck = 0; u.st.back = 0; return; } }
      const near = d < (bike ? 5 : 12), slowT = !pl.vehicle || sp < 2.2; if (near && slowT && seen && Math.abs(v.speed) < (bike ? 9 : 5)) { u.state = 'foot'; for (const n of u.crew) if (n.vehicle === v && !n.actor.down) n.leaveVehicle(); v.setControls({ brake: 1, hold: true }); return; }
      const cap = bike ? 6.6 : VCAP[lv] * (u.type === 'van' ? 0.9 : 1); let tx, tz, want = cap, direct = false;
      if (seen) { u.goal = null; u.arrived = false; const lead = clamp(d / 18, 0, 1.4), hx = Math.sin(a.heading), hz = Math.cos(a.heading); let ox = 0, oz = 0; if (pl.vehicle && sp > 4 && d < 30) { const side = u.role === 1 ? 1 : u.role === 2 ? -1 : 0; ox = Math.cos(a.heading) * side * 1.6 + hx * (side ? 3.5 : 0); oz = -Math.sin(a.heading) * side * 1.6 + hz * (side ? 3.5 : 0); } tx = a.pos.x + a.vel.x * lead + ox; tz = a.pos.z + a.vel.z * lead + oz; want = Math.min(cap, sp > 3 ? sp + clamp(d * 0.25, 2.5, 8) : clamp(d * 0.6, 2.5, cap)); if (near && slowT) want = 0; direct = d < 45 && (g.npcs.grid.clear(pos.x, pos.z, tx, tz, 40) || d < 9); }
      else if (!u.arrived && Math.hypot(this.w.core.last.x - pos.x, this.w.core.last.z - pos.z) > 13) { tx = this.w.core.last.x; tz = this.w.core.last.z; } else { u.arrived = true; if (!u.goal || (u.goalT -= dt) <= 0 || Math.hypot(u.goal.x - pos.x, u.goal.z - pos.z) < 8) { const c = this.w.core, r = c.radius * (u.goal ? 0.85 : 0.2), an = this.rng.next() * 6.283, q = g.npcs.nav.nearest(c.last.x + Math.sin(an) * r, c.last.z + Math.cos(an) * r, Q); u.goal = { x: q.x, z: q.z }; u.goalT = 9; u.pT = 0; } tx = u.goal.x; tz = u.goal.z; want = cap * 0.7; }
      this.driveUnit(u, v, tx, tz, want, direct, dt, d, seen); if (!v.upright) { u.flip = (u.flip || 0) + dt; if (u.flip > 1.6) { for (const n of u.crew) if (n.vehicle === v) n.leaveVehicle(); u.state = 'foot'; } } else u.flip = 0; if (v.flooded || v.broken || v.fallen) { for (const n of u.crew) if (n.vehicle === v) n.leaveVehicle(); u.state = 'foot'; }
    } else if (u.state === 'foot') {   // 相手が車で逃げたら車に戻る
      if (v && !v.wreck && !v.flooded && u.t > 3 && (d > 26 && sp > 5 || !seen && d > 30)) { let n = 0, ready = 0; for (const o of u.crew) { if (o.gone || o.actor.down) continue; n++; if (o.vehicle === v) { ready++; continue; } const dd = o.actor.pos.distanceTo(v.actor.pos); if (dd < 3 || (dd > 6 && !g.npcs.inView(o.actor.pos) && !g.npcs.inView(v.actor.pos, 3))) { if (o.enterVehicle(v, v.driver ? null : 0)) ready++; } else if (o.arrived() || o.bt > 1) { o.bt = 0; o.boarding = true; o.goTo(v.actor.pos.x, v.actor.pos.z, { run: true, onArrive: NOP }); } } if (n && ready >= n || (v.driver && (u.boardT = (u.boardT || 0) + dt) > 4)) { u.state = 'chase'; u.boardT = 0; u.t = 0; for (const o of u.crew) o.boarding = false; } } else for (const o of u.crew) o.boarding = false;
    }
  }
  driveUnit(u, v, tx, tz, want, direct, dt, d, seen) {
    const g = this.game, p = v.actor.pos, far = d > 75 && !g.npcs.inView(p, 3); let gx = tx, gz = tz; if (!direct) { if ((u.pT -= dt) <= 0 || !u.path) { u.pT = seen ? 1.1 : 3; const r = g.npcs.nav.route(p.x, p.z, tx, tz, (e) => e.width >= 2.9); if (r.length) { const o = offsetPolyline(r, 0.6); if (seen) o.push([tx, tz]); u.path = new Track(o); u.s = u.path.nearest(p.x, p.z); } } if (u.path) { const near = u.path.nearest(p.x, p.z); u.s = Math.max(near, u.s - 3); u.path.at(near + 5 + Math.abs(v.speed) * 0.75, Q); gx = Q.x; gz = Q.z; u.path.at(near + 9 + Math.abs(v.speed) * 1.4, P); const b = Math.abs(wrapAngle(P.heading - v.heading)); want = Math.max(Math.min(want, 3), want * clamp(1.25 - b * 0.6, 0.35, 1)); } }
    // 味方と人をよける
    const pv = g.player?.vehicle, hh = v.heading, fs = Math.sin(hh), fc = Math.cos(hh), vs = Math.abs(v.speed); for (const o of g.vehicles.list) {
      if (o === v || o === pv && seen) continue; const ox = o.actor.pos.x - p.x, oz = o.actor.pos.z - p.z, q = Math.hypot(ox, oz); if (q > 8 + vs * 1.7) continue; const al = ox * fs + oz * fc, la = ox * fc - oz * fs; if (al < 0) { if (q < 4 && o.unit) { gx -= fc * Math.sign(la || 1) * 2; gz += fs * Math.sign(la || 1) * 2; } continue; }
      const dh = Math.abs(Math.sin(wrapAngle(o.heading - hh))), W = o.def.dims[0] / 2 * (1 - dh) + o.def.dims[2] / 2 * dh + v.def.dims[0] / 2 + 0.35, gap = al - v.def.dims[2] / 2 - (o.def.dims[2] / 2 * (1 - dh) + o.def.dims[0] / 2 * dh); if (Math.abs(la) > W) continue; const os = Math.max(0, o.speed * Math.cos(wrapAngle(o.heading - hh))), side = la > 0 ? -1 : 1, block = o.unit?.state === 'hold', sh = W - Math.abs(la) + 0.6;
      gx += fc * side * sh * 1.4; gz -= fs * side * sh * 1.4; want = Math.min(want, os + Math.max(block ? 0 : 2.6, (gap - 1) * 0.8)); } const h = v.heading; for (const n of g.npcs.list) { if (n.vehicle || n.police && n.unit === u) continue; const dx = n.actor.pos.x - p.x, dz = n.actor.pos.z - p.z, al = dx * Math.sin(h) + dz * Math.cos(h), la = dx * Math.cos(h) - dz * Math.sin(h); if (al > 0 && al < 5 + Math.abs(v.speed) * 0.9 && Math.abs(la) < 1.5) { want = Math.min(want, al < 5 ? 1.5 : 5); gx -= Math.cos(h) * Math.sign(la || 1) * 2; gz += Math.sin(h) * Math.sign(la || 1) * 2; } }
    if (far) railTo(v, u.st, gx, gz, want); else { offRail(v); steerTo(v, gx, gz, want, u.st, dt, { aggressive: this.w.level >= 3 }); if (u.st.nStuck > 4 && !g.npcs.inView(p, 3)) { u.st.nStuck = 0; const q = this.roadSpot(60, 140, true); if (q) v.teleport(q.x, q.z, q.heading); } }
  }
  releaseCar(u) { if (u.v && !u.v.dead) { u.v.siren?.(false); if (this.game.npcs.inView(u.v.actor.pos, 3) || u.v.actor.pos.distanceTo(this.target().pos) < 40) { u.v.unit = null; u.v = null; } } }
  leave(u, dt, d) {
    const g = this.game, v = u.v; u.block?.remove(); u.block = null; u.lt = (u.lt || 0) + dt; if (v) v.siren?.(false); const pos = v ? v.actor.pos : u.crew.find((n) => !n.gone)?.actor.pos; if (!pos || ((d > 55 || u.lt > 6) && !g.npcs.inView(pos, 3) && u.crew.every((n) => n.gone || !g.npcs.inView(n.actor.pos))) || d > 200) { this.removeUnit(u); return; }
    if (v && v.driver && v.driver.kind !== 'player') { if (!u.home) { const an = this.rng.next() * 6.28, q = g.npcs.nav.nearest(pos.x + Math.sin(an) * 220, pos.z + Math.cos(an) * 220, {}); u.home = { x: q.x, z: q.z }; u.pT = 0; } this.driveUnit(u, v, u.home.x, u.home.z, 7, false, dt, d, false); }
  }
  /** 誰かが現場に着いたか */
  get onScene() { const l = this.w.core.last; for (const u of this.units) { if (u.state === 'leave' || u.state === 'hold') continue; const p = u.v?.actor.pos || u.crew[0]?.actor.pos; if (p && Math.hypot(p.x - l.x, p.z - l.z) < 24) return true; } return false; }
  /** 徒歩の警官（BEH.police） */
  officer(n, dt, a) {
    const w = this.w, core = w.core, p = n.actor.pos, u = n.unit; if (n.vehicle || n.boarding) return; if (!w.level || u?.state === 'leave' && !u.v) { n.target = null; if (n.soul) { n.persistent = false; n.setBehavior('routine'); return; } if (n.arrived() && !n.wait) { const q = this.game.npcs.strollTarget(n); if (q) n.goTo(q.x, q.z, { onArrive: NOP }); } if (n.d2 > 1200 && !this.game.npcs.inView(p)) this.game.npcs.despawn(n); return; }
    const pl = this.game.player, d = Math.sqrt(n.d2), dx = a.pos.x - p.x, dz = a.pos.z - p.z; n.runSpeed = n.arch === 'riot' ? 4.9 : n.villager ? 5.6 : 5.9; n.poseClip = 'idle';
    if (!core.seen) { if (n.post && u?.state === 'hold') { n.faceT = null; return; } if (n.arrived() && !n.wait) { if (n.rng.chance(0.4)) { n.busyT = 1; n.actor.heading += n.rng.sym(1); return; } const an = n.rng.next() * 6.283, r = Math.min(26, core.radius) * n.rng.next(); n.goTo(core.last.x + Math.sin(an) * r, core.last.z + Math.cos(an) * r, { run: n.rng.chance(0.5), onArrive: NOP }); } return; }
    // 重ならないよう間を空け、手を出すのは近い3人まで。残りは輪になって囲む
    let rank = 0; for (const o of this.officers) { if (o === n || o.gone || o.vehicle || o.actor.down) continue; if (o.d2 < n.d2) rank++; const ex = p.x - o.actor.pos.x, ez = p.z - o.actor.pos.z, e = Math.hypot(ex, ez) || 0.01; if (e < 0.8 && d < 8) { const k = (0.8 - e) * 2.6 / e; n.pushV.x += ex * k; n.pushV.z += ez * k; } }
    n.faceT = a; n.target = a; if (u?.state === 'hold' && d > 22) return; const v = pl.vehicle;
    if (n.netter && d > 3.5 && d < 12 && n.cd.net < n.t && !v && this.slowT <= 0 && !pl.down) { n.cd.net = n.t + 8; n.stop(); n.character.oneShot?.('throw', {}); n.busyT = 0.8; n.say(this.L.police('net'), 0, { force: true }); this.throwNet(p, a); return; } n.cd.net ??= n.t + 2;
    const fight = w.resisting || w.level >= 3 || n.actor.hp < n.actor.maxHp * 0.7; if (v) { if (Math.abs(v.speed) < 2.4 && d < 3.4) { w.nearCops++; n.pull = (n.pull || 0) + dt; if (n.pull > 1.3) { n.pull = 0; n.character.oneShot?.('pickup', {}); if (v.def.style !== 'car' || v.hp < v.def.hp * 0.6 || n.rng.chance(0.6)) { v.exit(pl, { force: false }); n.say('はい、降りましょうねー。', 0, { force: true }); } } n.stop(); return; } n.pull = 0; }
    else if (d < 1.75 && Math.abs(a.pos.y - p.y) < 1.4) { w.nearCops++; if (!fight || pl.down || w.core.arrestT > 0.6) { n.stop(); if (n.atkT <= 0) { n.atkT = 1.6; n.character.oneShot?.('pickup', { upper: true }); } return; } if (n.tryAttack(a)) return; }
    if (rank >= 3 && !v && d < 9) { const g = (n.uid * 2.4) % 6.283, r = 2.7 + (n.uid % 3) * 0.45, x = a.pos.x + Math.sin(g) * r, z = a.pos.z + Math.cos(g) * r; if (d > 2.3 && Math.hypot(x - p.x, z - p.z) < 0.8 || !this.game.npcs.grid.free(x, z)) { n.stop(); return; } if (n.bt > 0.5) { n.bt = 0; n.goTo(x, z, { run: d > 5, direct: true, onArrive: NOP }); } return; }
    if (d < 1.2) { n.stop(); return; } if (n.wait || n.busyT > 0) return; if (n.pi < n.path.length && n.bt < 0.45) return; n.bt = 0; const G = this.game.npcs.grid, lead = clamp(d / 9, 0, 0.9), tx = a.pos.x + a.vel.x * lead, tz = a.pos.z + a.vel.z * lead; void dx; void dz; if (G.clear(p.x, p.z, tx, tz, 60) || !G.free(a.pos.x, a.pos.z) && d < 8) n.goTo(tx, tz, { run: true, direct: true, onArrive: NOP }); else if (n.pi >= n.path.length || n.t - (n.cd.path || -9) > 1.6) { n.cd.path = n.t; n.goTo(a.pos.x, a.pos.z, { run: true, onArrive: NOP }); }
  }
  // ---- 投網
  throwNet(from, a) { const m = netMesh(); const n = { mesh: m, t: 0, d: 0.62, a: new V(from.x, from.y + 1.3, from.z), b: new V(a.pos.x + a.vel.x * 0.35, a.pos.y + 0.05, a.pos.z + a.vel.z * 0.35), life: 3 }; this.game.scene.add(m); this.nets.push(n); this.game.audio?.play?.('whoosh_big', { pos: from }); }
  updNets(dt) {
    for (let i = this.nets.length - 1; i >= 0; i--) { const n = this.nets[i]; n.t += dt; const k = Math.min(1, n.t / n.d); n.mesh.position.lerpVectors(n.a, n.b, k); n.mesh.position.y += Math.sin(k * Math.PI) * 1.4; n.mesh.scale.setScalar(0.15 + 0.85 * k); n.mesh.rotation.y += dt * (1 - k) * 9; if (k >= 1 && !n.done) { n.done = true; const a = this.target(), pl = this.game.player; if (Math.hypot(a.pos.x - n.b.x, a.pos.z - n.b.z) < 1.55 && !pl.vehicle) { this.slow(true); n.on = true; n.life = 2.8; this.game.ui?.help?.('網にかかった。[[攻撃]]を連打してほどけ。', 2.5); } } if (n.on) { const a = this.target(); n.mesh.position.copy(a.pos); n.mesh.scale.set(0.75, 1.9, 0.75); if (this.slowT <= 0) n.life = Math.min(n.life, n.t); } if (n.t > n.life) { n.mesh.removeFromParent(); n.mesh.geometry.dispose(); n.mesh.material.map.dispose(); n.mesh.material.dispose(); this.nets.splice(i, 1); } }
  }
  slow(on) { const p = this.game.player; if (!p) return; if (on) { this.slowT = 2.6; p.moveSpeedScale = 0.22; } else { this.slowT = 0; if (p.moveSpeedScale === 0.22) p.moveSpeedScale = 1; } }
}
const prune = (l) => { for (let i = l.length - 1; i >= 0; i--) if (l[i].gone) l.splice(i, 1); return l; };
void _a;
