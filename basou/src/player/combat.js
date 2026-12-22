// 戦闘。game.combat。誰も死なない（気絶まで）。
//   meleeHit(from, arcDeg, range, dmg, force, weapon) → 当たったactor配列
//   projectile(kind, origin, dir, from) kind: dentures|geta|soup|rocket
//   shoot(weaponId, from, origin, dir) 銃（NPCも使える） / explode(pos, radius, dmg, force, from, {source,scale,kind})
//   hitstop(steps) / slowmo(scale, sec) / equip(id) / spawnPickup(id,{x,z,y,ammo,respawn}) / reticle{active,target,spread,charge}
import * as THREE from 'three';
import { propModel } from './models.js';
import { clamp, wrap, fwdOf, rightOf, headingOf, heightAt, rayActors, waterAt } from './util.js';
const V = THREE.Vector3; const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _o = new V(), _r = new V(), _q = new THREE.Quaternion(), _out = [], _res = [], RH = { actor: null, dist: 0 };
/** 手の骨(handR)に対する持ち方。[位置, 回転XYZ, 拡大] 。武器モデルは原点=握り、+Y=先端 or +Z=銃口 */
export const GRIP = {
  cane: { p: [0, 0, 0], tip: 'down', y: -0.78 }, umbrella: { tip: 'up' }, daikon: { tip: 'up' }, kuwa: { tip: 'up', y: -0.35 }, dentures: { tip: 'palm' }, geta: { tip: 'palm' }, soup: { tip: 'cup' }, airgun: { tip: 'gun' }, shotgun: { tip: 'gun' }, rocket: { tip: 'gun' },
};
export default (game) => {
  const rng = game.rng.stream('combat'), pool = [], thrown = [], pickups = []; let stop = 0, slowT = 0, slowS = 1, base = null, cool = 0, atkT = 0, atk = null, combo = 0, comboT = 0, held = null, heldId = null, mag = {}, reloadT = 0, fired = 0, out = 0, wasAim = false;
  const W = () => game.data.weapons || {};
  const api = {
    name: 'combat', order: 220, busy: 0, faceYaw: null, reticle: { active: false, target: null, spread: 1, kind: null }, GRIP,
    get weapons() { return W(); }, get reloading() { return reloadT > 0; }, get mag() { return mag; },
    init() { game.combat = api; game.events.on('state', ({ to }) => { if (to !== 'play' && to !== 'cutscene') return; }); },
    reset() { for (const p of pool) kill(p); thrown.length = 0; for (const p of pickups.splice(0)) p.obj.removeFromParent(); stop = slowT = 0; if (base != null) { game.timeScale = base; base = null; } atk = null; api.busy = 0; api.faceYaw = null; mag = {}; cool = reloadT = 0; out = 0; },
    canAim() { const w = W()[game.player?.weapon]; return !!w && w.kind !== 'melee'; },
    hitstop(n = 3) { stop = Math.max(stop, n); }, slowmo(s = 0.3, sec = 1) { slowS = s; slowT = sec; },
    equip, meleeHit, projectile, shoot, explode, spawnPickup, trackThrown(body, from, mass) { thrown.push({ body, from, mass, t: 0, hit: new Set(), v: 0 }); }, update, frame,
  };
  function equip(id) {
    const ch = game.player?.character; if (held) { ch?.detach?.(held); held.removeFromParent(); held = null; heldId = null; } atk = null; api.busy = 0; api.faceYaw = null; if (!id || !ch) return; const w = W()[id]; if (!w?.model) return; heldId = id; held = new THREE.Group(); const m = propModel(w.model), g = GRIP[id] || {}; held.add(m); orient(held, m, g, ch); ch.attach?.('handR', held); reloadT = 0;
  }
  /** 手の骨の軸は人物側に依存: character.grip があればそれを使う */
  function orient(h, m, g, ch) {
    const k = ch.gripBasis; if (k) h.quaternion.copy(k); if (ch.gripPos) h.position.copy(ch.gripPos);
    if (g.tip === 'down') { m.rotation.x = Math.PI; m.position.y = -(g.y ?? 0); m.position.y = 0.78; } else if (g.tip === 'palm') m.position.y = 0.02; else if (g.y) m.position.y = g.y; h.userData.grip = g.tip;
  }
  const chest = (a, o) => o.copy(a.pos).setY(a.pos.y + (a.down ? 0.3 : a.height * 0.68));
  const crime = (type, pos, severity, by, victim) => { if (by?.kind === 'player') game.events.emit('crime', { type: victim?.kind === 'police' ? 'police' : type, pos, severity: victim?.kind === 'police' ? Math.max(3, severity) : severity, by, victim }); };
  const foe = (from, a) => !(from && a.faction && from.faction === a.faction && from.kind !== 'player' && a.kind !== 'player') && a !== from && !(from?.kind === 'player' && a.ally);

  function meleeHit(from, arc, range, dmg, force, weapon) {
    const h = from.heading, fx = Math.sin(h), fz = Math.cos(h), ca = Math.cos(arc * Math.PI / 360); _res.length = 0; const L = game.actors?.query?.(from.pos.x, from.pos.z, range + 1, null, _out) || []; let got = 0;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (!foe(from, a) || a === from.inVehicle?.actor || a.inVehicle || a.hidden || a.kind === 'prop') continue; let dx = a.pos.x - from.pos.x, dz = a.pos.z - from.pos.z; if (Math.abs(a.pos.y - from.pos.y) > 1.7) continue;
      if (a.kind === 'vehicle') { const v = a.owner; if (!v?.cur) continue; _a.copy(from.pos).setY(v.cur.p.y).sub(v.cur.p).applyQuaternion(_q.copy(v.cur.q).invert()); const [w, , l] = v.def.dims, cx = clamp(_a.x, -w / 2, w / 2), cz = clamp(_a.z, -l / 2, l / 2); _b.set(cx, v.def.dims[1] * 0.6, cz).applyQuaternion(v.cur.q).add(v.cur.p); dx = _b.x - from.pos.x; dz = _b.z - from.pos.z; const d = Math.hypot(dx, dz); if (d > range || (d > 0.2 && (dx * fx + dz * fz) / d < ca)) continue; a.takeHit?.({ dmg, dir: new V(fx, 0.1, fz), force: force * 0.6, from, weapon, type: 'blunt' }); game.fx?.burst?.('spark', _b, { scale: 0.45 }); game.audio?.play?.('metal_hit', { pos: _b }); if (!v.playerOwned) crime('property', from.pos, 1, from); if (v.locked === false && rng.chance(0.15)) game.fx?.burst?.('glass', _b, { scale: 0.5 }); if (v.driver && v.driver !== from && dmg > 22 && v.def.style !== 'car') v.exit(v.driver, { force: new V(fx * 4, 3, fz * 4) }); _res.push(a); got = Math.max(got, 1); continue; }
      const d = Math.hypot(dx, dz), lim = range + a.radius; if (d > lim || (d > 0.35 && (dx * fx + dz * fz) / d < ca)) continue; if (d > 1e-3) { dx /= d; dz /= d; } else { dx = fx; dz = fz; }
      if (d > 1) { _o.copy(from.pos).y += 0.9; _d.set(dx, 0, dz); if (game.physics?.raycast(_o, _d, d - 0.3, { groups: game.physics.G.RAY_WORLD })) continue; }
      const dir = new V(dx * 0.7 + fx * 0.5, 0.16 + force * 0.025, dz * 0.7 + fz * 0.5).normalize(); a.takeHit?.({ dmg, dir, force, from, weapon, type: 'blunt', ragdoll: force > 9 }); chest(a, _b); _b.x -= dx * 0.15; _b.z -= dz * 0.15; game.fx?.burst?.('impact', _b, { scale: 0.5 + force * 0.05, dir }); if (weapon === 'daikon') game.fx?.burst?.('leaf', _b, { scale: 0.6 }); crime('assault', from.pos, force > 9 ? 2 : 1, from, a); _res.push(a); got = 2;
    }
    fwdOf(h, _a); _b.copy(from.pos).addScaledVector(_a, range * 0.75); _b.y += 0.95; const nb = game.world?.breakAt?.(_b, 0.65, force * 1.6, from); if (nb) got = Math.max(got, 1); pushProps(_b, 0.8, _a, force * 0.5);
    if (got && from.kind === 'player') { api.hitstop(got === 2 ? clamp(Math.round(2 + force * 0.42), 3, 8) : 2); game.cam?.shake?.(clamp(force / 34, 0.08, 0.42), 0.16); game.audio?.play?.(got === 2 ? (force > 8 ? 'hit_heavy' : 'hit_light') : 'thud', { pos: _b }); } return _res;
  }
  function pushProps(c, r, dir, f) {
    const P = game.physics; if (!P?.world) return; const sh = new P.R.Ball(r), B = P.G.BITS; P.world.intersectionsWithShape(c, { x: 0, y: 0, z: 0, w: 1 }, sh, (co) => { const b = co.parent(); if (b?.isDynamic()) { const t = b.translation(), m = Math.min(b.mass(), 60); let dx = dir ? dir.x : t.x - c.x, dy = dir ? 0.35 : t.y - c.y + 0.8, dz = dir ? dir.z : t.z - c.z; const l = Math.hypot(dx, dy, dz) || 1; const k = f * m / l * (dir ? 1 : clamp(1.2 - l / r * 0.8, 0.2, 1)); b.applyImpulseAtPoint({ x: dx * k, y: dy * k, z: dz * k }, { x: t.x, y: t.y + 0.08, z: t.z }, true); } return true; }, undefined, ((B.WORLD << 16) | B.PROP) >>> 0);
  }

  // ---- 狙い
  function softLock(o, d, range, cone) { const l = game.actors?.list || []; let best = null, bs = cone; for (const a of l) { if (a.kind === 'player' || a.kind === 'prop' || a.down || a.inVehicle || a.ally || a.hidden || a.kind === 'vehicle') continue; chest(a, _a).sub(o); const D = _a.length(); if (D > range || D < 0.3) continue; const an = Math.acos(clamp(_a.dot(d) / D, -1, 1)); if (an < bs) { _a.multiplyScalar(1 / D); if (game.physics.raycast(o, _a, D - 0.4, { groups: game.physics.G.RAY_WORLD })) continue; bs = an; best = a; } } return best; }
  /** プレイヤーの射線: 銃口_o と方向_d を決める */
  function aimLine(range) {
    const p = game.player, a = p.actor, y = game.cam?.yaw ?? a.heading, aiming = p.aiming || !!p.vehicle; rightOf(y, _r); _o.copy(a.pos).addScaledVector(_r, 0.16); _o.y += a.height * (p.vehicle ? 1.05 : 0.8); fwdOf(aiming ? y : a.heading, _a); _o.addScaledVector(_a, 0.45);
    if (aiming && game.cam?.aimRay) { game.cam.aimRay(_b, _c); const w = game.physics.raycast(_b, _c, 140, { groups: game.physics.G.RAY_SOLID, excludeBody: p.vehicle?.body || p.body }); let D = w ? w.dist : 140; if (D < 3.4) D = 3.4 + 4; if (rayActors(game, _b, _c, D, a, RH)) D = RH.dist + 0.2; _d.copy(_b).addScaledVector(_c, D).sub(_o).normalize(); const t = softLock(_o, _d, range, 0.065); if (t) _d.copy(chest(t, _a)).sub(_o).normalize(); return t; }
    _d.copy(_a).setY(0.02).normalize(); const t = softLock(_o, _d, Math.min(range, 26), 0.55); if (t) { _d.copy(chest(t, _a)).sub(_o).normalize(); api.faceYaw = headingOf(_d.x, _d.z); } return t;
  }
  function shoot(id, from, o, d) {
    const w = W()[id]; if (!w) return; const wo = o.clone(), wd = d.clone(), n = w.pellets || 1, hits = new Map(); game.fx?.burst?.('muzzle', wo, { dir: wd, scale: id === 'shotgun' ? 1.1 : 0.35 }); game.audio?.play?.(w.sound || 'shot', { pos: wo }); game.npcs?.alarm?.(wo, id === 'shotgun' ? 55 : 22, 'shot'); crime('shoot', wo, id === 'shotgun' ? 3 : 2, from);
    for (let i = 0; i < n; i++) {
      const s = (w.spread || 0) * Math.PI / 180; _c.copy(wd); _c.x += rng.gauss() * s * 0.55; _c.y += rng.gauss() * s * 0.4; _c.z += rng.gauss() * s * 0.55; _c.normalize(); const h = game.physics.raycast(wo, _c, w.range, { groups: game.physics.G.RAY_SOLID, excludeBody: from.inVehicle?.body }); let D = h ? h.dist : w.range; const ha = rayActors(game, wo, _c, D, from, RH, 0.06);
      if (ha) { const a = ha.actor; D = ha.dist; hits.set(a, (hits.get(a) || 0) + 1); _b.copy(wo).addScaledVector(_c, D); if (i < 3) game.fx?.burst?.('impact', _b, { scale: 0.5, dir: _c }); }
      else if (h) { _b.copy(h.point); const veh = h.data?.vehicle, nn = h.normal; if (veh) { veh.takeHit({ dmg: w.dmg * 0.8, dir: _c.clone(), force: 0.6, from, weapon: id, type: 'shot' }); if (i < 4) game.fx?.burst?.('spark', _b, { scale: 0.5, dir: nn }); } else { if (i < 5) game.fx?.burst?.('chip', _b, { scale: 0.6, dir: nn }); game.fx?.decal?.('bullet', _b, nn, 0.07); if (h.body?.isDynamic?.()) h.body.applyImpulseAtPoint({ x: _c.x * 3, y: _c.y * 3 + 0.6, z: _c.z * 3 }, _b, true); } game.world?.breakAt?.(_b, 0.35, w.force * 2.2, from); }
      if (n === 1 || i < 3) game.fx?.tracer?.(wo, _c, D);
    }
    for (const [a, c] of hits) { const dist = a.pos.distanceTo(wo), fall = clamp(1.25 - dist / w.range, 0.3, 1), F = n > 1 ? w.force * clamp(c / n * 1.6, 0.35, 1) * fall : w.force; a.takeHit?.({ dmg: w.dmg * c * fall, dir: new V(wd.x, 0.22, wd.z).normalize(), force: F, from, weapon: id, type: 'shot', ragdoll: F > 6 }); crime('assault', wo, 2, from, a); } return hits.size;
  }
  function explode(pos, radius = 4, dmg = 40, force = 12, from = null, { source = null, scale = null, kind = 'explosion' } = {}) {
    const c = pos.clone(), sc = scale ?? radius / 4.5; game.fx?.burst?.(kind, c, { scale: sc }); if (kind === 'explosion' || sc > 0.7) game.fx?.decal?.('scorch', _a.set(c.x, heightAt(game, c.x, c.z) + 0.03, c.z), null, radius * 0.55); game.audio?.play?.(kind === 'firework' ? 'firework' : 'explosion', { pos: c, vol: clamp(sc, 0.4, 1) }); const cd = c.distanceTo(game.camera.position); game.cam?.shake?.(clamp(sc * 1.1 * (1 - cd / 90), 0, 1.4), 0.55); game.npcs?.alarm?.(c, 60 + radius * 6, 'explosion'); crime('property', c, 3, from);
    const L = game.actors?.query?.(c.x, c.z, radius + 2, null, []) || []; for (const a of L) { if (a === source || a.inVehicle) continue; const v = a.kind === 'vehicle' ? a.owner : null; const d = Math.max(0, Math.hypot(a.pos.x - c.x, (a.pos.y + a.height * 0.4 - c.y) * 0.6, a.pos.z - c.z) - (v ? a.radius * 0.6 : 0)); if (d > radius) continue; const k = 1 - d / radius; const dir = new V(a.pos.x - c.x, 0, a.pos.z - c.z); if (dir.lengthSq() < 0.01) dir.set(rng.sym(), 0, rng.sym()); dir.normalize().setY(0.75).normalize(); const self = a === from ? 0.45 : 1; a.takeHit?.({ dmg: dmg * (0.35 + 0.65 * k) * self * (v ? 0.9 : 1), dir, force: force * (0.45 + 0.55 * k), from, weapon: kind === 'firework' ? 'rocket' : 'explosion', type: 'blast', ragdoll: true }); if (a.kind !== 'vehicle') crime('assault', c, 3, from, a); }
    pushProps(c, radius, null, force * 0.8); game.world?.breakAt?.(c, radius * 0.8, 60, from);
  }

  // ---- 飛び道具
  function projectile(kind, origin, dir, from, o = {}) {
    let p = pool.find((q) => !q.on && q.kind === kind); if (!p) { p = { kind, obj: propModel(kind), pos: new V(), vel: new V(), side: new V() }; pool.push(p); } const w = W()[kind] || { speed: 18 }; p.on = true; p.t = 0; p.from = from; p.w = w; p.pos.copy(origin); p.vel.copy(dir).normalize().multiplyScalar(o.speed || w.speed); p.st = 'fly'; p.hit = null; p.nh = 0; p.seen = new Set(); p.seed = rng.next() * 50; p.scale = kind === 'dentures' ? 2.1 : 1; p.obj.scale.setScalar(p.scale); game.scene.add(p.obj); p.obj.position.copy(p.pos); if (kind === 'soup') p.vel.y += 3.6; if (kind === 'geta') p.vel.y += 1.5; if (kind === 'dentures') { rightOf(headingOf(dir.x, dir.z), _a); p.vel.addScaledVector(_a, -4.5 * Math.min(0.6, (o.dist || 10) / w.speed)); } if (kind === 'dentures' && from.kind === 'player') out++; if (kind === 'rocket') { game.audio?.play?.('rocket', { pos: p.pos }); p.vel.multiplyScalar(0.55); } return p;
  }
  function kill(p) { if (!p.on) return; p.on = false; p.obj.removeFromParent(); if (p.kind === 'dentures' && p.from?.kind === 'player') { out = Math.max(0, out - 1); if (held && heldId === 'dentures') held.visible = true; } game.fx?.trailEnd?.(p); }
  function stepProj(p, dt) {
    p.t += dt; const w = p.w, sp = p.vel.length(); p.obj.visible = true;
    if (p.kind === 'dentures' && p.st === 'bite') { const a = p.hit; p.nt -= dt; chest(a, p.pos); p.pos.y += 0.25; p.obj.position.copy(p.pos); p.obj.rotation.z = Math.sin(p.t * 40) * 0.35; if (p.nt <= 0 || a.alive === false) p.st = 'back'; return; }
    if (p.kind === 'dentures') { if (p.st === 'fly' && p.t > 0.62) p.st = 'back'; if (p.st === 'back') { _a.copy(p.from.pos); _a.y += p.from.height * 0.85; _a.sub(p.pos); const D = _a.length(); if (D < 0.6 || p.t > 6) { kill(p); game.audio?.play?.('denture_catch', { pos: p.from.pos }); return; } p.vel.lerp(_a.multiplyScalar((w.speed + 3) / D), 1 - Math.exp(-7 * dt)); if (p.t > 2.5) { p.pos.addScaledVector(p.vel, dt); p.obj.position.copy(p.pos); return; } } else { rightOf(headingOf(p.vel.x, p.vel.z), _a); p.vel.addScaledVector(_a, 9 * dt); } }
    else if (p.kind === 'rocket') { const n = p.seed; p.vel.multiplyScalar(1 + 1.9 * dt); if (sp > w.speed) p.vel.multiplyScalar(w.speed / sp); const k = 11 * clamp(p.t * 1.6, 0.1, 1) * dt; p.vel.x += Math.sin(p.t * 13 + n) * k * 2.2; p.vel.y += (Math.sin(p.t * 9 + n * 2) + 0.05) * k * 1.4; p.vel.z += Math.cos(p.t * 11 + n * 3) * k * 2.2; _a.copy(p.vel).normalize(); game.fx?.burst?.('rocket', _b.copy(p.pos).addScaledVector(_a, -0.3), { dir: _a.multiplyScalar(-1), scale: 0.5 }); let near = p.t > 1.9; if (!near && p.t > 0.12) { const L = game.actors?.query?.(p.pos.x, p.pos.z, 1.5, null, _out) || []; for (const a of L) if (a !== p.from && a.kind !== 'prop' && a !== p.from?.inVehicle?.actor && !a.inVehicle && !a.down && p.pos.y > a.pos.y - 0.6 && p.pos.y < a.pos.y + a.height + 1) near = true; } if (near) { explode(p.pos, w.radius, w.dmg, w.force, p.from, { kind: 'firework', scale: 1 }); kill(p); return; } }
    else p.vel.y -= (p.kind === 'geta' ? 6 : 13) * dt;
    const s2 = p.vel.length(), L = s2 * dt; _d.copy(p.vel).multiplyScalar(1 / Math.max(1e-4, s2)); const h = game.physics.raycast(p.pos, _d, L + 0.08, { groups: game.physics.G.RAY_SOLID, excludeBody: p.from?.inVehicle?.body, filter: p.from?.kind === 'player' ? (c) => c.handle !== game.player.collider?.handle : null }); const ha = rayActors(game, p.pos, _d, h ? h.dist : L + 0.1, p.from, RH, 0.14);
    if (ha && !p.seen.has(ha.actor)) { const a = ha.actor; p.seen.add(a); if (onHit(p, a, _d)) return; }
    else if (h) { const n = h.normal.clone(), pt = h.point.clone(), body = h.body, data = h.data; if (onWall(p, pt, n, body, data)) return; }
    else p.pos.addScaledVector(p.vel, dt); const wy = waterAt(game, p.pos.x, p.pos.z); if (wy != null && p.pos.y < wy && p.kind !== 'dentures') { game.fx?.burst?.('water', p.pos, { scale: 0.5 }); if (p.kind === 'rocket') explode(p.pos, w.radius * 0.7, w.dmg * 0.6, w.force, p.from, { kind: 'firework', scale: 0.7 }); kill(p); return; }
    p.obj.position.copy(p.pos); if (p.kind === 'rocket') { p.obj.lookAt(_a.copy(p.pos).add(p.vel)); } else if (p.kind === 'soup') p.obj.rotation.x = Math.min(2.4, p.t * 3.2); else { p.obj.rotation.y += dt * (p.kind === 'dentures' ? 26 : 9); p.obj.rotation.x += dt * (p.kind === 'geta' ? 19 : 7); } if (p.kind === 'soup' && (p.ft = (p.ft || 0) - dt) < 0) { p.ft = 0.04; game.fx?.burst?.('steam', p.pos, { scale: 0.35 }); } if (p.t > 8) kill(p);
  }
  function onHit(p, a, d) {
    const w = p.w, dir = new V(d.x, 0.2, d.z).normalize(); if (p.kind === 'soup') { splash(p); return true; } if (p.kind === 'rocket') { explode(p.pos, w.radius, w.dmg, w.force, p.from, { kind: 'firework', scale: 1 }); kill(p); return true; }
    a.takeHit?.({ dmg: w.dmg, dir, force: w.force, from: p.from, weapon: p.kind, type: p.kind === 'dentures' ? 'bite' : 'blunt', stun: p.kind === 'dentures' ? 1.6 : 0 }); chest(a, _b); game.fx?.burst?.('impact', _b, { scale: 0.7, dir }); game.audio?.play?.(p.kind === 'dentures' ? 'denture_bite' : 'geta_hit', { pos: _b }); crime('assault', p.from?.pos || a.pos, 1, p.from, a); if (p.from?.kind === 'player') api.hitstop(3); if (p.kind === 'dentures') { if (p.st === 'fly') { p.st = 'bite'; p.hit = a; p.nt = 0.5; return true; } return false; } p.vel.multiplyScalar(-0.25); p.vel.y = 3; p.nh++; return false;
  }
  function onWall(p, pt, n, body, data) {
    const w = p.w; if (p.kind === 'soup') { p.pos.copy(pt).addScaledVector(n, 0.1); splash(p, n); return true; } if (p.kind === 'rocket') { if (p.nh++ < 1 && n.y > 0.5 && p.t < 1.2) { p.vel.reflect(n).multiplyScalar(0.8); p.pos.copy(pt).addScaledVector(n, 0.1); return false; } p.pos.copy(pt).addScaledVector(n, 0.2); explode(p.pos, w.radius, w.dmg, w.force, p.from, { kind: 'firework', scale: 1 }); kill(p); return true; }
    data?.vehicle?.takeHit({ dmg: w.dmg * 0.6, dir: _c.copy(p.vel).normalize().clone(), force: 1, from: p.from, weapon: p.kind, type: 'blunt' }); if (body?.isDynamic?.()) body.applyImpulseAtPoint({ x: p.vel.x * 0.5, y: 1.5, z: p.vel.z * 0.5 }, pt, true); game.world?.breakAt?.(pt, 0.4, w.force * 3, p.from);
    if (p.vel.length() > 5) game.audio?.play?.('thud', { pos: pt, vol: 0.5 }); if (p.kind === 'dentures') { if (p.st === 'fly') { p.st = 'back'; p.vel.reflect(n).multiplyScalar(0.6); } p.pos.copy(pt).addScaledVector(n, 0.12); return false; } p.vel.reflect(n).multiplyScalar(0.42); p.pos.copy(pt).addScaledVector(n, 0.05); if (p.vel.length() < 1.5 || p.nh++ > 4) { p.st = 'rest'; p.restT = 5; p.obj.position.copy(p.pos); } return false;
  }
  function splash(p, n = null) { const w = p.w; game.fx?.burst?.('soup', p.pos, { scale: 1 }); game.fx?.burst?.('steam', p.pos, { scale: 1.6 }); if (n) game.fx?.decal?.('wet', p.pos, n, 0.9); game.audio?.play?.('splash_hot', { pos: p.pos }); const L = game.actors?.query?.(p.pos.x, p.pos.z, w.radius, null, []) || []; for (const a of L) { if (a === p.from || a.kind === 'vehicle' || a.inVehicle || Math.abs(a.pos.y - p.pos.y) > 2.4) continue; const dir = new V(a.pos.x - p.pos.x, 0.2, a.pos.z - p.pos.z).normalize(); a.takeHit?.({ dmg: w.dmg, dir, force: w.force, from: p.from, weapon: 'soup', type: 'blunt', stun: w.stun }); crime('assault', p.pos, 1, p.from, a); } kill(p); }

  // ---- 落ちている武器
  function spawnPickup(id, { x, z, y = null, ammo = 0, respawn = 0 } = {}) { const obj = propModel(W()[id]?.model || id); const g = new THREE.Group(); g.add(obj); if (!/soup|geta|dentures/.test(id)) obj.rotation.z = Math.PI / 2 - 0.05; const yy = y ?? heightAt(game, x, z); g.position.set(x, yy + 0.06, z); game.scene.add(g); const p = { id, obj: g, x, y: yy, z, ammo, respawn, off: 0, remove() { const i = pickups.indexOf(p); if (i >= 0) pickups.splice(i, 1); g.removeFromParent(); } }; pickups.push(p); return p; }
  function updPickups(dt) { const a = game.player?.actor; if (!a) return; for (let i = pickups.length - 1; i >= 0; i--) { const p = pickups[i]; if (p.off > 0) { p.off -= dt; if (p.off <= 0) p.obj.visible = true; continue; } if (game.player.vehicle || (a.pos.x - p.x) ** 2 + (a.pos.z - p.z) ** 2 > 1.3 || Math.abs(a.pos.y - p.y) > 1.6) continue; game.player.giveWeapon(p.id, p.ammo || W()[p.id]?.ammo || Infinity); game.ui?.toast?.(`${W()[p.id]?.name || p.id} を手に入れた`, 'weapon'); game.audio?.play?.('pickup', { pos: a.pos }); if (p.respawn) { p.off = p.respawn; p.obj.visible = false; } else p.remove(); } }

  function updThrown(dt) { for (let i = thrown.length - 1; i >= 0; i--) { const t = thrown[i]; t.t += dt; if (t.t > 4 || !t.body.isValid()) { thrown.splice(i, 1); continue; } const v = t.body.linvel(), s = Math.hypot(v.x, v.y, v.z), p = t.body.translation(); if (t.v > 6 && s < t.v * 0.55) { _b.set(p.x, p.y, p.z); game.world?.breakAt?.(_b, 0.6, t.v * Math.sqrt(t.mass) * 0.8, t.from); game.audio?.play?.('thud', { pos: _b, vol: 0.7 }); } t.v = s; if (s < 3.5) continue; const L = game.actors?.query?.(p.x, p.z, 0.45, null, _out) || []; for (const a of L) { if (a === t.from || a.kind === 'prop' || t.hit.has(a) || a.inVehicle || p.y > a.pos.y + a.height + 0.2 || p.y < a.pos.y - 0.4) continue; if (a.kind === 'vehicle') continue; t.hit.add(a); const f = clamp(s * Math.sqrt(t.mass) * 0.22, 2, 15); a.takeHit?.({ dmg: clamp(s * Math.sqrt(t.mass) * 0.7, 6, 60), dir: new V(v.x, 1.2, v.z).normalize(), force: f, from: t.from, weapon: 'throw', type: 'blunt', ragdoll: f > 6 }); crime('assault', a.pos, 2, t.from, a); api.hitstop(4); game.audio?.play?.('hit_heavy', { pos: a.pos }); t.body.setLinvel({ x: v.x * 0.3, y: v.y * 0.3 + 1, z: v.z * 0.3 }, true); } } }

  // ---- 入力
  function startMelee(w, id) {
    const p = game.player, a = p.actor, c = w.combo[combo % w.combo.length]; atk = { c, w, id, t: 0, hit: false, buf: false }; api.busy = 1; comboT = 0; fwdOf(a.heading, _a); const mx = game.input.axis('moveX'), my = game.input.axis('moveY'); let want = a.heading; if (Math.hypot(mx, my) > 0.3) { fwdOf(game.cam?.yaw ?? 0, _b); rightOf(game.cam?.yaw ?? 0, _c); want = headingOf(_b.x * my + _c.x * mx, _b.z * my + _c.z * mx); }
    let best = null, bs = 3.6; const L = game.actors?.query?.(a.pos.x, a.pos.z, 3.4, null, _out) || []; for (const t of L) { if (t === a || t.kind === 'vehicle' || t.kind === 'prop' || t.down || t.inVehicle || t.ally) continue; const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, d = Math.hypot(dx, dz), an = Math.abs(wrap(headingOf(dx, dz) - want)); if (an > 1.5) continue; const s = d + an * 1.3; if (s < bs) { bs = s; best = t; } }
    const h = best ? headingOf(best.pos.x - a.pos.x, best.pos.z - a.pos.z) : want; api.faceYaw = h; const D = best ? Math.hypot(best.pos.x - a.pos.x, best.pos.z - a.pos.z) : 1.6, l = clamp((D - w.range * 0.7) * 4.2, 0.6, 5.2); fwdOf(h, _a); p.lunge(_a.x * l, _a.z * l); const nat = p.character.oneShot?.(c.clip, { fade: 0.07, speed: 1 }) || c.dur; if (nat > c.dur * 1.25) p.character.oneShot?.(c.clip, { fade: 0.07, speed: nat / c.dur }); game.audio?.play?.(c.force > 9 ? 'whoosh_big' : 'whoosh', { pos: a.pos, vol: 0.6 }); if (c.force > 9 && rng.chance(0.4)) game.audio?.play?.('ume_effort', { pos: a.pos });
  }
  function useRanged(id, w) {
    const p = game.player, a = p.actor; if (cool > 0 || reloadT > 0) return; if (id === 'dentures' && out > 0) return; const am = p.inventory[id]; if (!(am > 0)) { if (game.input.pressed('attack')) { game.audio?.play?.('empty', { pos: a.pos }); game.ui?.toast?.(w.kind === 'gun' ? '弾がない' : '品切れだ'); } return; }
    let tgt = aimLine(w.range || 45); const dir = _d.clone(), o = _o.clone(); cool = w.cool + (w.at || 0); api.busy = Math.max(api.busy, 1); fired = 0.28 + (w.at || 0); if (p.aiming) api.faceYaw = null; else api.faceYaw = headingOf(dir.x, dir.z); if (Number.isFinite(am)) p.inventory[id] = am - 1;
    const go = () => { if (w.kind === 'gun') { shoot(id, a, o, dir); game.cam?.kick?.(w.recoil || 1); if (p.vehicle) { /* 車上は反動なし */ } else if (id === 'shotgun' && !p.crouching) { p.lunge(-dir.x * 3.4, -dir.z * 3.4); } } else { projectile(id, o, dir, a, { dist: tgt ? tgt.pos.distanceTo(a.pos) : 12 }); game.cam?.kick?.((w.recoil || 0.3)); if (id !== 'rocket' && held && heldId === id) { held.visible = false; } } };
    if (w.at) { pend = { t: w.at, go: () => { tgt = aimLine(w.range || 45); dir.copy(_d); o.copy(_o); go(); } }; } else go(); if (!p.vehicle) p.character.oneShot?.(w.clip || 'fire', { upper: true, fade: 0.06 });
    if (w.mag) { mag[id] = (mag[id] ?? w.mag) - 1; if (mag[id] <= 0) { if (w.reload) { reloadT = w.reload; game.audio?.play?.('reload', { pos: a.pos }); if (!p.vehicle) setTimeoutStep(0.35, () => p.character.oneShot?.('reload', { upper: true })); } mag[id] = w.mag; } }
  }
  let pend = null; const later = []; const setTimeoutStep = (t, f) => later.push({ t, f });
  function update(dt) {
    // 時間演出（1呼出し=実時間1/60秒）
    if (stop > 0 || slowT > 0) { if (base == null) base = game.timeScale; if (stop > 0) { stop--; game.timeScale = 0.05; } else { slowT -= 1 / 60; game.timeScale = slowS; } } else if (base != null) { game.timeScale = base; base = null; }
    const p = game.player; if (!p?.actor) return; const I = game.input, on = p.control && game.state === 'play', id = p.weapon, w = W()[id]; if (cool > 0) cool -= dt; if (reloadT > 0) reloadT -= dt; if (fired > 0) { fired -= dt; if (fired <= 0 && !atk) { api.busy = 0; api.faceYaw = null; } } comboT += dt; if (comboT > 0.55 && !atk) combo = 0; for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) later.splice(i, 1)[0].f(); if (pend && (pend.t -= dt) <= 0) { const f = pend; pend = null; if (!p.down) f.go(); }
    if (held && !held.visible && cool <= 0 && !(heldId === 'dentures' && out > 0)) held.visible = !(p.inventory[heldId] <= 0);
    if (atk) { atk.t += dt; const c = atk.c; if (p.mode !== 'foot') { atk = null; api.busy = 0; api.faceYaw = null; } else { if (on && atk.t > 0.1 && I.pressed('attack')) atk.buf = true; if (!atk.hit && atk.t >= c.at) { atk.hit = true; meleeHit(p.actor, atk.w.arc, atk.w.range, c.dmg, c.force, atk.id); } if (atk.t >= c.dur * (atk.buf ? 0.72 : 1)) { const b = atk.buf; atk = null; combo++; comboT = 0; api.busy = 0; api.faceYaw = null; if (b && on && w?.kind === 'melee') startMelee(w, id); } } }
    else if (on && w && !p.held && (p.mode === 'foot' || p.mode === 'drive') && !(p.swimming)) {
      const at = I.pressed('attack') || (I.down('attack') && w.kind !== 'melee');
      if (p.mode === 'drive') { if (at && cool <= 0 && p.vehicle?.def) { if (w.kind === 'melee') { if (p.vehicle.def.style !== 'car' || /senior/.test(p.vehicle.type)) { cool = 0.5; const c = w.combo[w.combo.length - 1]; p.character.oneShot?.('swing', { upper: true }); game.audio?.play?.('whoosh_big', { pos: p.actor.pos }); const sp = Math.abs(p.vehicle.speed); meleeHit(p.actor, 300, w.range + 0.7, c.dmg + sp, c.force + sp * 0.4, id); } } else useRanged(id, w); } }
      else if (at) { if (w.kind === 'melee') startMelee(w, id); else useRanged(id, w); }
    }
    if (p.aiming && !wasAim && p.mode === 'foot') { _o.copy(p.actor.pos).y += p.actor.height * 0.8; fwdOf(game.cam?.yaw ?? p.actor.heading, _d); const t = softLock(_o, _d, Math.min(45, w?.range || 45), 0.32); if (t) game.cam?.aimAt?.(chest(t, _a)); } wasAim = p.aiming;
    const R = api.reticle; R.active = on && (p.aiming || (p.mode === 'drive' && w && w.kind !== 'melee')); R.kind = id; R.spread = (w?.spread || 0.5) + Math.min(3, p.speed * 0.3) + (cool > 0 ? 1.5 : 0); if (R.active && (R.tick = (R.tick || 0) + 1) % 4 === 0) { R.target = aimLine(w.range || 45); if (!p.aiming && !p.vehicle) api.faceYaw = null; } else if (!R.active) R.target = null;
    for (const q of pool) if (q.on) { if (q.st === 'rest') { q.restT -= dt; if (q.restT < 0) kill(q); } else stepProj(q, dt); } updThrown(dt); updPickups(dt);
  }
  /** 構えている間は銃身を実際に狙う向きへ合わせる（投射物は60Hz位置のまま描く） */
  let gunK = 0; const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _m = new THREE.Matrix4(), UP = new V(0, 1, 0), ZERO = new V();
  function frame(al, dt = 1 / 60) {
    const p = game.player; if (!held || held.userData.grip !== 'gun' || !held.parent) { gunK = 0; return; } gunK = clamp(gunK + (p._upper === 'aim_rifle' && !reloadT0() ? dt : -dt) / 0.16, 0, 1); const b = p.character.gripBasis; if (b) held.quaternion.copy(b); if (gunK <= 0) return;
    held.parent.getWorldQuaternion(_q0).invert(); const h = p.actor.heading, k = p.aiming ? clamp(game.cam?.pitch || 0, -0.8, 0.6) : 0; _a.set(Math.sin(h) * Math.cos(k), Math.sin(k), Math.cos(h) * Math.cos(k)); _m.lookAt(_a, ZERO, UP); _q1.setFromRotationMatrix(_m).premultiply(_q0); held.quaternion.slerp(_q1, gunK * gunK * (3 - 2 * gunK));
  }
  const reloadT0 = () => reloadT > 0 && reloadT < (W()[heldId]?.reload || 0) - 0.3;
  game.combat = api; return api;
};
