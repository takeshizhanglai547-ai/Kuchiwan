// 主人公・鬼塚ウメ。game.player
// mode: foot | enter | exit | drive | ragdoll | getup | mantle | roll | swim | ko
import * as THREE from 'three';
import { loadCharacterClass, FallbackCharacter } from './charfallback.js';
import { clamp, damp, wrap, turnToward, approach, smooth, fwdOf, rightOf, headingOf, heightAt, surfaceAt, waterAt } from './util.js';
const V = THREE.Vector3; const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _q = new THREE.Quaternion(), _out = [], DOWN = new V(0, -1, 0), IDQ = { x: 0, y: 0, z: 0, w: 1 };
export const TUNE = { walk: 3.1, slow: 1.5, sprint: 8.6, crouch: 1.45, swim: 1.9, aim: 1.9, accel: 26, stop: 30, airAccel: 7, gravity: 18, jump: 5.7, radius: 0.24, stamDrain: 8.5, stamRegen: 15 };
const JACK = ['[[借りるだけ]]だ。返すとは言ってねえ。', '席を譲れ。[[年寄り]]だぞ。', '降りろ。[[病院の予約]]が九時なんだ。', 'シルバーシートだ。ここは。', '免許？　[[返納した]]。だから要らねえ。', 'あんた、歩いたほうが[[長生き]]するぞ。'];
const DRIVER = ['えっ、あ、はい……えっ？', 'まだローンが……！', 'おばあちゃん！？', '保険、きくかなあ……', 'ひいっ、どうぞ！'];
const HURT = ['いてて。[[湿布]]くれ。', '腰に来たぞ。', '……効かんな。', '今のは覚えた。'];
const FLOAT = 0.36;
export default (game) => {
  let P = null, ctrl = null, ragVel = new V(), seatFrom = new V(), seatTo = new V(); const R = game.rng.stream('player'), hv = new V(), prev = new V(), cur = new V(); let vy = 0, prevH = 0, curH = 0, coyote = 0, jbuf = 0, airT = 0, fallV = 0, stepD = 0, crouchK = 0, halfH = 0, lockT = 0, bumpT = 0, regenWait = 0, koT = 0, promptShown = false, settle = 0, visY = 0, idleT = 0;
  const actor = { id: 'player', kind: 'player', pos: new V(), vel: new V(), heading: 0, radius: 0.27, height: 1.48, hp: 100, maxHp: 100, alive: true, down: false, faction: 'player', name: '鬼塚ウメ', takeHit: (h) => api.takeHit(h) };
  const api = {
    name: 'player', order: 200, actor, character: null, vehicle: null, mode: 'foot', stamina: 100, maxStamina: 100, weapon: 'fist', inventory: { fist: Infinity }, aiming: false, control: true, grounded: true, crouching: false, sprinting: false, speed: 0, exhausted: false, carrying: null, held: null, invuln: 0, kos: 0, moveSpeedScale: 1, TUNE,
    get pos() { return actor.pos; }, get heading() { return api.vehicle ? api.vehicle.heading : actor.heading; }, set heading(h) { actor.heading = curH = prevH = h; },
    get hp() { return actor.hp; }, set hp(v) { actor.hp = clamp(v, 0, actor.maxHp); }, get down() { return actor.down; },
    async init() {
      game.player = api; actor.owner = api; P = game.physics; const C = await loadCharacterClass(game); const mk = async (K) => { const c = new K(game, 'ume', { seed: 1, player: true }); if (c.ready) await c.ready; return c; };
      try { api.character = await mk(C); } catch (e) { console.warn('[player] character failed, fallback:', e?.message || e); api.character = await mk(FallbackCharacter); }
      if (api.character.height > 1 && api.character.height < 2) actor.height = api.character.height; game.scene.add(api.character.root);
      halfH = (actor.height - FLOAT - TUNE.radius * 2) / 2; const RR = P.R, B = P.G.BITS; api.body = P.world.createRigidBody(RR.RigidBodyDesc.kinematicPositionBased()); api.collider = P.setData(P.world.createCollider(RR.ColliderDesc.capsule(halfH, TUNE.radius).setCollisionGroups(P.G.PLAYER).setMass(48), api.body), { tag: 'player', actor });
      ctrl = P.world.createCharacterController(0.03); ctrl.setUp({ x: 0, y: 1, z: 0 }); ctrl.setMaxSlopeClimbAngle(1.0); ctrl.setMinSlopeSlideAngle(1.05); ctrl.disableAutostep(); ctrl.disableSnapToGround(); ctrl.setApplyImpulsesToDynamicBodies(true); ctrl.setCharacterMass(42);
      api.kccGroups = (((B.PLAYER | B.WORLD) << 16) | (B.WORLD | B.VEHICLE | B.PROP | B.WALL_ONLY_PEOPLE)) >>> 0;
      game.events.on('state', ({ to }) => { if (to === 'cutscene') { hv.set(0, 0, 0); if (api.vehicle) api.vehicle.setControls({ brake: 1, hold: true }); } });
    },
    reset() {
      const s = game.data.pois?.spawn || { x: 0, z: 0, heading: 0 }; if (api.vehicle) api.vehicle.exit(api, { silent: true }); if (api.held) release(0); actor.hp = 100; api.stamina = 100; actor.down = false; actor.alive = true; api.mode = 'foot'; game.actors?.remove?.(actor); game.actors?.add?.(actor); api.teleport(s.x, s.z, s.heading || 0);
      api.inventory = { fist: Infinity, cane: Infinity, dentures: Infinity }; api.setWeapon('fist');
    },
    teleport(x, z, h = actor.heading, y = null) {
      safeN = 0; if (api.vehicle) { api.vehicle.teleport(x, z, h, y); return; } if (api.mode === 'ragdoll' || api.mode === 'ko') { api.character.setRagdoll?.(false); actor.down = false; } api.mode = 'foot'; actor.pos.set(x, y ?? actor.pos.y, z); game.vehicles?.staticTick?.(true); const gy = y ?? topFloor(x, z); actor.pos.set(x, gy + 0.02, z); prev.copy(actor.pos); cur.copy(actor.pos); actor.heading = curH = prevH = h; hv.set(0, 0, 0); vy = 0; actor.vel.set(0, 0, 0); fallV = 0; airT = 0; settle = 2;
      if (P) { api.collider.setEnabled(true); syncBody(true); } game.actors?.touch?.(actor); game.cam?.snap?.(h);
    },
    respawn(reason = 'ko') {
      const id = reason === 'arrested' ? 'koban' : 'clinic', p = game.data.pois?.pois?.find((q) => q.id === id); if (api.vehicle) api.vehicle.exit(api, { silent: true }); api.held && release(0); api.character.setRagdoll?.(false); actor.down = false; actor.hp = reason === 'arrested' ? Math.max(60, actor.hp) : 100; api.stamina = 100; api.mode = 'foot'; api.invuln = 2.5; let x = 0, z = 0, h = 0;
      if (p) { h = p.heading || 0; x = p.x + Math.sin(h) * 8; z = p.z + Math.cos(h) * 8; const s = game.world?.spawnPointNear?.(x, z, 0, 14); if (s) { x = s.x; z = s.z; } } api.teleport(x, z, h); if (api.character.play) { loco = false; } game.wanted?.clear?.(); game.events.emit('player:respawn', { reason });
    },
    setControl(b) { api.control = !!b; if (!b) { api.aiming = false; hv.multiplyScalar(0.3); } },
    heal(n, silent = false) { actor.hp = clamp(actor.hp + n, 0, actor.maxHp); if (!silent) api.character.setExpression?.('smile', 0.7); },
    giveWeapon(id, ammo = Infinity) { if (!id) return; const w = game.data.weapons?.[id], c = api.inventory[id]; const inf = !w?.ammo && id !== 'geta'; if (inf || ammo === Infinity) api.inventory[id] = Infinity; else api.inventory[id] = Math.min((w?.max || 60), (Number.isFinite(c) ? c : 0) + ammo); if (c === undefined) api.setWeapon(id); },
    setWeapon(id) { if (api.inventory[id] === undefined || (api.held && id !== 'fist')) return false; if (id === api.weapon && api._wset) return true; api._wset = true; api.weapon = id; game.combat?.equip?.(id); game.events.emit('player:weapon', { id }); return true; },
    cycleWeapon(n) { const w = game.data.weapons || {}; const l = Object.keys(w).filter((k) => api.inventory[k] !== undefined); const i = l.indexOf(api.weapon); if (l.length) api.setWeapon(l[(i + n + l.length) % l.length]); },
    /** 任務用: 手に物を持つ（Object3D）。null で離す */
    carry(o) { const ch = api.character; if (api.carrying) { ch.detach?.(api.carrying); api.carrying.removeFromParent(); api.carrying = null; } if (o) { api.carrying = o; ch.attach?.('handR', o); } },
    takeHit(h) {
      if (api.mode === 'ko' || (api.invuln > 0 && h.weapon !== 'eject')) return false; if (api.mode === 'ragdoll' && h.type !== 'blast') return false; let d = h.dmg || 0; if (game.economy?.hasPerk?.('armor')) d *= 0.7; if (api.vehicle && h.type !== 'fall') d *= 0.45; if (api.mode === 'roll' && h.type !== 'vehicle' && h.type !== 'blast') return false;
      actor.hp = Math.max(0, actor.hp - d); regenWait = 7; if (d > 0) { game.events.emit('player:hurt', { dmg: d, hit: h }); game.cam?.shake?.(clamp(d / 40, 0.08, 0.7), 0.25); if (d > 14 && R.chance(0.35)) game.ui?.subtitle?.(R.pick(HURT), { who: 'ウメ', sec: 2, priority: 1 }); } game.events.emit('actor:hit', { actor, hit: h });
      if (actor.hp <= 0) { if (api.vehicle) api.vehicle.exit(api, { silent: true }); ko(h); return true; } if (api.vehicle) return true;
      const f = h.force || 0; if (h.ragdoll || (!h.soft && (f > 8.5 || h.type === 'blast'))) { api.knock(_d.copy(h.dir || DOWN).multiplyScalar(f)); } else if (d > 3 && api.mode === 'foot') { api.character.oneShot?.('hit', { upper: true }); hv.addScaledVector(h.dir || DOWN, Math.min(4, f * 0.6)).setY(0); } return true;
    },
    /** 速度ベクトルで吹っ飛ばす */
    knock(vel, min = 1.1) {
      if (api.vehicle) api.vehicle.exit(api, { silent: true }); if (api.held) release(2); api.mode = 'ragdoll'; api.modeT = 0; api.ragMin = min; actor.down = true; api.aiming = false; ragVel.copy(vel); const ch = api.character; ch.root.position.copy(actor.pos); ch.root.rotation.set(0, actor.heading, 0); ch.root.updateMatrixWorld(true); api.collider.setEnabled(false); if (ch.root.parent !== game.scene) game.scene.add(ch.root); loco = false;
      ch.setRagdoll?.(true, { impulse: _c.copy(vel).multiplyScalar(48).clone(), velocity: vel.clone() }); ch.setExpression?.('surprise', 1); game.audio?.play?.('ume_ugh', { pos: actor.pos });
    },
    onEnterVehicle(v) { api.vehicle = v; api.mode = 'drive'; api.collider.setEnabled(false); actor.vel.set(0, 0, 0); api.aiming = false; loco = false; if (api.held) release(0); game.combat?.equip?.(api.weapon); hidePrompt(); },
    onExitVehicle(v, { force, pos }) { api.vehicle = null; actor.pos.copy(pos); prev.copy(pos); cur.copy(pos); curH = prevH = actor.heading = v.heading; hv.copy(v.actor.vel).setY(0).clampLength(0, 5); vy = 0; fallV = 0; airT = 0; api.collider.setEnabled(true); syncBody(true); if (!force) { api.mode = 'exit'; api.modeT = 0; loco = false; } },
    tryEnter() { const v = game.vehicles?.nearestEnterable?.(actor.pos); if (!v) return false; startEnter(v); return true; },
    enterVehicle(v, instant = true) { if (instant) { const d = v.driver; if (d && d !== actor) v.exit(d); v.enter(api, 0); } else startEnter(v); },
    lunge(x, z) { hv.x += x; hv.z += z; },
    grab, release, update, lateUpdate, frame, dispose() { api.character?.dispose?.(); },
  };
  let loco = false; const ent = { v: null, ph: 0, t: 0, jack: null };
  // カプセルは足元から FLOAT 浮かせる（段差・小石を踏み越え、床との擦れで止まらない）。床は別に探る
  const cap = (o) => o.set(actor.pos.x, actor.pos.y + FLOAT + TUNE.radius + halfH - crouchK * 0.2, actor.pos.z);
  const topFloor = (x, z) => heightAt(game, x, z);
  const hidePrompt = () => { if (promptShown) { game.ui?.promptVehicle?.(null); promptShown = false; } };
  const playable = () => api.control && game.state === 'play';
  function ko(h) { api.kos++; api.knock(_d.copy(h?.dir || DOWN).multiplyScalar(Math.max(4, h?.force || 0)).add(_a.set(0, 2, 0)), 9); api.mode = 'ko'; koT = 0; actor.alive = true; game.combat?.slowmo?.(0.3, 1.1); game.events.emit('player:ko', { by: h?.from || null, hit: h }); game.ui?.bigText?.('気絶'); game.fx?.stars?.(actor, 5); }
  function startEnter(v) {
    const seat = 0; ent.v = v; ent.ph = 0; ent.t = 0; ent.seat = seat; api.mode = 'enter'; api.aiming = false; v.doorPos(seat, ent.door ||= new V(), actor.pos); seatFrom.copy(actor.pos); ent.dur = clamp(actor.pos.distanceTo(ent.door) / 4.6, 0.02, 0.8); ent.open = v.def.style !== 'car' || /senior|tractor|combine|bulldozer/.test(v.type); hv.set(0, 0, 0); if (api.held) release(0); hidePrompt(); api.collider.setEnabled(false);
  }
  function updEnter(dt) {
    const v = ent.v; ent.t += dt; const ch = api.character; if (v.dead || v.wreck || v.burning) { api.mode = 'foot'; api.collider.setEnabled(true); syncBody(true); return; }
    if (ent.ph === 0) {   // 扉まで歩く
      v.doorPos(ent.seat, ent.door, seatFrom); const k = clamp(ent.t / ent.dur, 0, 1); actor.pos.lerpVectors(seatFrom, ent.door, k); if (k < 1) face(headingOf(ent.door.x - seatFrom.x, ent.door.z - seatFrom.z), 14, dt); setLoco({ speed: k < 1 ? 3.6 : 0 }); if (Math.abs(v.speed) > 6 && ent.t > 0.3) { api.mode = 'foot'; api.collider.setEnabled(true); syncBody(true); return; }
      if (k >= 1) { ent.ph = 1; ent.t = 0; const dr = v.driver; if (dr && dr !== actor) { ent.jack = dr; ent.need = 0.5; loco = false; ch.oneShot?.('pickup', { speed: 1.6 }); } else if (v.locked) { ent.jack = null; ent.need = 0.55; loco = false; ch.oneShot?.('punch1', {}); } else { ent.jack = null; ent.need = 0; } ent.did = false; }
      return;
    }
    const to = _a.copy(v.seatPos[ent.seat]).applyQuaternion(v.cur.q).add(v.cur.p); face(headingOf(to.x - ent.door.x, to.z - ent.door.z), 16, dt);
    if (ent.ph === 1) {
      if (!ent.did && ent.t >= ent.need * 0.55) {
        ent.did = true; if (ent.jack) { const s = _b.copy(ent.door).sub(v.cur.p).setY(0).normalize(); const vel = s.clone().multiplyScalar(4.6).add(_c.set(0, 2.6, 0)); const dr = ent.jack; v.exit(dr, { force: vel }); game.ui?.subtitle?.(R.pick(JACK), { who: 'ウメ', sec: 2.6, priority: 3 }); (dr.owner?.say || (() => 0)).call(dr.owner, R.pick(DRIVER), 2.5); game.events.emit('crime', { type: dr.kind === 'police' ? 'police' : 'carjack', pos: actor.pos, severity: dr.kind === 'police' ? 4 : 2, by: actor, victim: dr }); game.audio?.play?.('body_hit', { pos: actor.pos }); v.playerOwned = true; }
        else if (v.locked) { v.locked = false; _b.copy(to).setY(v.cur.p.y + v.def.dims[1] * 0.72).lerp(ent.door, 0.35); game.fx?.burst?.('glass', _b, { scale: 1 }); game.audio?.play?.('glass', { pos: actor.pos }); game.ui?.subtitle?.('鍵は[[肘]]だ。', { who: 'ウメ', sec: 1.8, priority: 2 }); game.events.emit('crime', { type: 'theft', pos: actor.pos, severity: 2, by: actor, v }); v.playerOwned = true; }
      }
      if (ent.t >= ent.need) { ent.ph = 2; ent.t = 0; loco = false; const d = ch.oneShot?.('enter_car', { speed: ent.open ? 1.7 : 1.25 }) || 0.7; ent.need = ent.open ? 0.32 : clamp(d * 0.8, 0.4, 0.75); game.audio?.play?.(ent.open ? 'cloth' : 'door_open', { pos: actor.pos }); if (!v.playerOwned && !v.free && v.type !== 'seniorcar' && !v.driver) { game.events.emit('crime', { type: 'theft', pos: actor.pos, severity: 1, by: actor, v }); v.playerOwned = true; } }
      return;
    }
    const k = smooth(ent.t / ent.need); _b.copy(to); _b.y -= 0.45; actor.pos.lerpVectors(ent.door, _b, k); actor.pos.y += Math.sin(k * Math.PI) * 0.12; actor.heading = curH = turnToward(curH, v.heading, 9 * dt);
    if (ent.t >= ent.need) { v.enter(api, ent.seat); if (!ent.open) game.audio?.play?.('door_close', { pos: actor.pos }); if (v.type === 'seniorcar' && !api._sc) { api._sc = true; game.ui?.subtitle?.('時速6キロ。[[法定]]どおりだ。', { who: 'ウメ', sec: 2.6, priority: 1 }); } }
  }
  const face = (h, rate, dt) => { actor.heading = curH = turnToward(curH, h, rate * dt); };
  const setLoco = (o) => { api.character.setLocomotion?.(o); loco = true; };

  // ---- 持ち上げ
  const near = { c: null, d: 9 };
  function findProp() {
    near.c = null; near.d = 9; fwdOf(actor.heading, _a); _b.copy(actor.pos).addScaledVector(_a, 0.65); _b.y += 0.55; const B = P.G.BITS, sh = api._ball ||= new P.R.Ball(0.85);
    P.world.intersectionsWithShape(_b, { x: 0, y: 0, z: 0, w: 1 }, sh, (c) => { const b = c.parent(); if (b && b.isDynamic() && b.mass() < 75) { const u = P.userData(c); if (u?.vehicle || u?.actor?.kind === 'vehicle' || u?.noCarry) return true; const t = b.translation(), d = Math.hypot(t.x - _b.x, t.y - _b.y, t.z - _b.z); if (d < near.d) { near.d = d; near.c = c; near.u = u; } } return true; }, undefined, ((B.WORLD << 16) | B.PROP) >>> 0); return near.c;
  }
  function grab() {
    if (api.held || api.mode !== 'foot') return false; const c = findProp(); if (!c) return false; const b = c.parent(); api.held = { body: b, col: c, u: near.u, mass: b.mass(), t: 0, groups: c.collisionGroups() }; b.setBodyType(P.R.RigidBodyType.KinematicPositionBased, true); c.setCollisionGroups(0); api._wprev = api.weapon; game.combat?.equip?.(null); api.character.oneShot?.('pickup', { speed: 1.5 }); loco = false; lockT = 0.25; game.audio?.play?.('grab', { pos: actor.pos }); game.events.emit('player:grab', { u: near.u }); return true;
  }
  /** speed=0 はそっと置く */
  function release(speed = 0) {
    const h = api.held; if (!h) return; api.held = null; if (!h.body.isValid()) return; h.body.setBodyType(P.R.RigidBodyType.Dynamic, true); h.col.setCollisionGroups(h.groups); const v = _b;
    if (speed > 2) { game.cam?.aimDir?.(v) || fwdOf(actor.heading, v); v.y += 0.22; v.normalize().multiplyScalar(speed * clamp(1.25 - h.mass / 90, 0.45, 1.15)); h.body.setAngvel({ x: R.sym(5), y: R.sym(3), z: R.sym(5) }, true); game.combat?.trackThrown?.(h.body, actor, h.mass); } else { fwdOf(actor.heading, v).multiplyScalar(0.8).add(hv); }
    h.body.setLinvel({ x: v.x + hv.x * 0.5, y: v.y, z: v.z + hv.z * 0.5 }, true); game.combat?.equip?.(api.weapon);
  }
  function updHeld(dt) {
    const h = api.held; if (!h) return; h.t += dt; if (!h.body.isValid()) { api.held = null; return; } fwdOf(curH, _a); const k = smooth(h.t / 0.28), y = actor.pos.y + 0.87; const fz = h.mass > 25 ? 0.6 : 0.5; const t = h.body.translation(); _b.set(cur.x + _a.x * fz, y, cur.z + _a.z * fz); const s = 0.25 + 0.75 * k; h.body.setNextKinematicTranslation({ x: t.x + (_b.x - t.x) * s, y: t.y + (_b.y - t.y) * s, z: t.z + (_b.z - t.z) * s }); _q.setFromAxisAngle(_c.set(0, 1, 0), curH); h.body.setNextKinematicRotation(_q);
  }

  // ---- 壁登り
  const man = { from: new V(), to: new V(), t: 0, d: 0.4 };
  function tryMantle(maxH) {
    fwdOf(actor.heading, _a); let hit = false, D = 0; for (const y of [0.45, 0.85, 1.3]) { if (y > maxH) break; _b.copy(actor.pos).y += y; const h = P.raycast(_b, _a, TUNE.radius + 0.55, { groups: P.G.RAY_SOLID, exclude: api.collider }); if (h && h.normal.y < 0.5 && (!h.body || !h.body.isDynamic() || h.data?.vehicle)) { hit = true; D = Math.max(D, h.dist); } } if (!hit) return false;
    _b.copy(actor.pos).addScaledVector(_a, D + 0.24); _b.y += maxH + 0.45; const top = P.raycast(_b, DOWN, maxH + 0.4, { groups: P.G.RAY_SOLID, exclude: api.collider }); if (!top || top.normal.y < 0.7 || top.data?.vehicle?.driver) return false; const H = top.point.y - actor.pos.y; if (H < 0.45 || H > maxH) return false; man.to.copy(top.point); _b.copy(top.point).y += 0.1; if (P.raycast(_b, _c.set(0, 1, 0), 1.25, { groups: P.G.RAY_WORLD })) return false;
    man.from.copy(actor.pos); man.t = 0; man.H = H; man.d = 0.2 + H * 0.22; api.mode = 'mantle'; loco = false; api.character.oneShot?.('mantle', { speed: 1 }) || api.character.oneShot?.('jump', {}); game.audio?.play?.('ume_effort', { pos: actor.pos }); return true;
  }

  function update(dt) {
    api.modeT = (api.modeT || 0) + dt; if (api.invuln > 0) api.invuln -= dt; if (lockT > 0) lockT -= dt; const I = game.input, on = playable(); prev.copy(cur); prevH = curH; api.sprinting = false; actor.phase = api.mode === 'enter' || api.mode === 'exit' || api.mode === 'getup' || api.invuln > 0;
    // 体力: 半分まではひとりでに戻る
    if (regenWait > 0) regenWait -= dt; else if (actor.hp < 50 && api.mode !== 'ko') actor.hp = Math.min(50, actor.hp + dt * 2.2);
    if (on && !api.vehicle && api.mode === 'foot') { for (let i = 1; i <= 8; i++) if (I.pressed('weapon' + i)) pickSlot(i); if (I.pressed('weaponNext')) api.cycleWeapon(1); if (I.pressed('weaponPrev')) api.cycleWeapon(-1); } else if (on && api.vehicle) { for (let i = 1; i <= 8; i++) if (I.pressed('weapon' + i)) pickSlot(i); }
    switch (api.mode) {
      case 'enter': updEnter(dt); break;
      case 'drive': drive(dt, I, on); break;
      case 'exit': if (api.modeT < 0.01 + dt) api.character.oneShot?.('exit_car', { speed: 1.6 }); if (api.modeT > 0.38) api.mode = 'foot'; move(dt, null, false); break;
      case 'mantle': { man.t += dt; const k = clamp(man.t / man.d, 0, 1), up = smooth(Math.min(1, k * 1.55)), f = smooth(clamp((k - 0.35) / 0.65, 0, 1)); actor.pos.set(man.from.x + (man.to.x - man.from.x) * f, man.from.y + (man.to.y - man.from.y) * up, man.from.z + (man.to.z - man.from.z) * f); syncBody(); if (k >= 1) { api.mode = 'foot'; vy = 0; airT = 0; fallV = 0; fwdOf(actor.heading, hv).multiplyScalar(on ? 2.4 * Math.min(1, Math.hypot(I.axis('moveX'), I.axis('moveY'))) : 0); } break; }
      case 'ragdoll': case 'ko': ragdoll(dt); break;
      case 'getup': if (api.modeT > api.getupD) { api.mode = 'foot'; actor.down = false; loco = false; api.collider.setEnabled(true); syncBody(true); } else move(dt, null, false); break;
      case 'roll': roll(dt, I, on); break;
      default: foot(dt, I, on);
    }
    updHeld(dt); upperPose();
    if (api.mode !== 'drive' && api.mode !== 'ragdoll' && api.mode !== 'ko') { actor.vel.set(hv.x, vy, hv.z); }
    cur.copy(actor.pos); if (api.mode === 'foot' && api.grounded && Math.abs(visY - cur.y) < 0.6) cur.y = visY = damp(visY, cur.y, 24, dt); else visY = cur.y; actor.heading = curH; api.speed = api.vehicle ? Math.abs(api.vehicle.speed) : Math.hypot(hv.x, hv.z);
    const wantSt = api.sprinting || (api.vehicle && api.boostStam); if (!wantSt) api.stamina = Math.min(api.maxStamina, api.stamina + TUNE.stamRegen * dt * (api.speed < 1 ? 1.4 : 1)); if (api.exhausted && api.stamina > 28) api.exhausted = false;
  }
  /** 上半身だけの構え: 持ち上げ・銃の構え。切り替わる時だけ指示する(1回ものの動きは人物側が元の構えへ戻す) */
  function upperPose() {
    const C = game.combat, w = game.data.weapons?.[api.weapon], firing = !api.vehicle && (C?.busy || C?.reloading) && w && (w.kind === 'gun' || w.kind === 'rocket'); let want = null;
    if (api.mode === 'foot' && !api.swimming) { if (api.held) want = 'carry_idle'; else if (w && (w.kind === 'gun' || w.kind === 'rocket') && (api.aiming || firing)) want = 'aim_rifle'; }
    if (want === api._upper) return; api._upper = want; if (want) api.character.play?.(want, { upper: true, fade: 0.14 }); else api.character.stopUpper?.(0.2);
  }
  const pickSlot = (i) => { const w = game.data.weapons || {}, l = Object.keys(w).filter((k) => w[k].slot === i && api.inventory[k] !== undefined); if (!l.length) return; const j = l.indexOf(api.weapon); api.setWeapon(l[(j + 1) % l.length]); };
  const syncBody = (hard) => { cap(_a); if (hard) { api.body.setTranslation(_a, true); P.world.propagateModifiedBodyPositionsToColliders(); } api.body.setNextKinematicTranslation(_a); };

  function foot(dt, I, on) {
    let mx = 0, my = 0; if (on) { mx = I.axis('moveX'); my = I.axis('moveY'); } const mag = Math.min(1, Math.hypot(mx, my));
    const busy = game.combat?.busy || 0; const ranged = game.combat?.canAim?.(); api.aiming = on && !api.held && ranged && I.down('aim'); const cy = game.cam?.yaw ?? actor.heading;
    if (on) {
      if (I.pressed('crouch')) api.crouching = !api.crouching; if (I.pressed('jump')) jbuf = 0.14; if (I.pressed('enter') && lockT <= 0) { if (api.tryEnter()) return; }
      if (I.pressed('drop') && lockT <= 0) { if (api.held) release(0); else if (!grab()) game.ui?.toast?.('持てる物がない'); } if (api.held && I.pressed('attack') && lockT <= 0) { api.character.oneShot?.('throw', { upper: true }); release(15); lockT = 0.3; game.audio?.play?.('whoosh', { pos: actor.pos }); }
      if (I.pressed('dodge') && api.grounded && api.stamina > 12 && lockT <= 0 && !api.held) { startRoll(mx, my, mag, cy); return; }
      if (I.pressed('taunt') && mag < 0.1) { loco = false; const c = R.pick(['dance', 'taiso', 'cheer', 'wave']); lockT = 0; api.taunting = api.character.oneShot?.(c, {}) || 1.5; game.events.emit('player:taunt', { clip: c, pos: actor.pos }); }
    }
    let wx = 0, wz = 0, target = 0; const sw = swimming(dt); wade(dt);
    if (mag > 0.08) {
      fwdOf(cy, _a); rightOf(cy, _b); wx = _a.x * my + _b.x * mx; wz = _a.z * my + _b.z * mx; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l;
      const spr = on && I.down('sprint') && api.stamina > 0 && !api.exhausted && !api.aiming && !busy && mag > 0.5; if (spr) { api.crouching = false; }
      target = sw ? TUNE.swim * (spr ? 1.5 : 1) : api.crouching ? TUNE.crouch : api.aiming ? TUNE.aim : spr ? TUNE.sprint : mag < 0.6 ? TUNE.slow : TUNE.walk; target *= (sw ? 1 : 1 - 0.5 * clamp((wadeD - 0.25) / 0.8, 0, 1)) * api.moveSpeedScale * (api.held ? clamp(1.05 - api.held.mass / 120, 0.5, 1) : 1); if (busy) target *= 0.42;
      if (spr) { api.sprinting = true; const k = game.economy?.hasPerk?.('stamina') ? 0.6 : 1; api.stamina = Math.max(0, api.stamina - TUNE.stamDrain * k * dt); if (api.stamina <= 0) { api.exhausted = true; game.ui?.subtitle?.('……ちょっと[[休ませろ]]。', { who: 'ウメ', sec: 1.8, priority: 1 }); } }
    }
    if (api.taunting > 0) { api.taunting -= dt; if (mag > 0.08) { api.taunting = 0; loco = false; } }
    // 加速: 全力疾走中は向きを変えにくい（重さ）
    const sp0 = Math.hypot(hv.x, hv.z); let ac = target > 0 ? TUNE.accel : TUNE.stop; if (sp0 > 5.5) ac *= target > 0 ? 0.62 : 0.55; if (!api.grounded && !sw) ac = TUNE.airAccel; const dx = wx * target - hv.x, dz = wz * target - hv.z, dl = Math.hypot(dx, dz), st = Math.min(dl, ac * dt); if (dl > 1e-5) { hv.x += dx / dl * st; hv.z += dz / dl * st; }
    if (game.combat?.faceYaw != null) face(game.combat.faceYaw, 20, dt); else if (api.aiming) face(cy, 18, dt); else if (mag > 0.08) face(headingOf(wx, wz), sp0 > 5.5 ? 8.5 : 13, dt);
    // 跳ぶ・登る
    if (jbuf > 0) { jbuf -= dt; if (!sw && !api.held && tryMantle(1.75)) { jbuf = 0; return; } if (coyote > 0 && !sw) { jbuf = 0; coyote = 0; vy = TUNE.jump; api.grounded = false; api.jumped = true; api.crouching = false; loco = false; api.character.oneShot?.('jump', {}); game.audio?.play?.('ume_effort', { pos: actor.pos, vol: 0.6 }); } else if (sw && tryMantle(2.1)) { jbuf = 0; return; } }
    if (!api.grounded && !sw && airT > 0.12 && mag > 0.3 && vy < 3 && !api.held && tryMantle(1.3)) return;
    move(dt, sw, on); pushPeople(dt, on);
    // 表示
    const v2 = Math.hypot(hv.x, hv.z);
    if (sw) { if (api._anim !== 'swim') { api.character.play?.('swim', {}); api._anim = 'swim'; } loco = false; } else if (api._anim === 'swim') api._anim = null;
    if (!sw && !(api.taunting > 0)) { if (!api.grounded && airT > 0.35) { if (api._anim !== 'fall') { api.character.play?.('fall', {}); api._anim = 'fall'; loco = false; } } else if (api.grounded) { api._anim = null; const s = Math.sin(curH - headingOf(hv.x, hv.z)); setLoco({ speed: v2 * (api.aiming && Math.cos(curH - headingOf(hv.x, hv.z)) < -0.3 ? -1 : 1), strafe: api.aiming ? s * Math.min(1, v2) : 0, turn: wrap(curH - prevH) / dt, crouch: api.crouching }); } }
    crouchK = damp(crouchK, api.crouching ? 1 : 0, 12, dt); if (api.collider.halfHeight) { const hh = halfH - crouchK * 0.2; if (Math.abs((api._hh ?? halfH) - hh) > 0.01) { api._hh = hh; api.collider.setHalfHeight(hh); } }
    if (api.grounded && v2 > 0.6) { stepD += v2 * dt; const L = v2 > 5.5 ? 1.05 : 0.68; if (stepD > L) { stepD = 0; const s = surfaceAt(game, actor.pos.x, actor.pos.z); game.audio?.play?.('step_' + (s === 'asphalt' || s === 'floor' || s === 'rock' ? 'hard' : s === 'gravel' ? 'gravel' : s === 'paddy' || s === 'water' ? 'water' : 'soft'), { pos: actor.pos, vol: v2 > 5.5 ? 0.6 : 0.25 }); if (v2 > 5.5 && s !== 'floor') { _a.copy(actor.pos).y += 0.05; game.fx?.burst?.(s === 'paddy' || s === 'water' ? 'water' : 'dust', _a, { scale: s === 'asphalt' ? 0.18 : 0.42 }); } } }
    // 乗車案内
    if (on && (api._pt = (api._pt || 0) - dt) < 0) { api._pt = 0.12; const v = game.vehicles?.nearestEnterable?.(actor.pos); const l = v ? (v.driver ? `${v.def.name}を借りる` : v.def.style === 'horse' ? '馬に乗る' : `${v.def.name}に乗る`) : null; if (l !== api._pl) { api._pl = l; api.vehiclePrompt = l; promptShown = !!l; game.ui?.promptVehicle?.(l); } } else if (!on && api.vehiclePrompt) { api.vehiclePrompt = api._pl = null; hidePrompt(); }
  }
  let hangT = 0, footT = 0, safeT = -99, safeN = 0; const safe = [new V(), new V()];
  let swimK = false, wadeD = 0, wadeT = 0, outT = 0; const drift = { x: 0, z: 0 }, flowV = { x: 0, z: 0 };
  /** 水の中: 流れに押される・歩みが重い・しぶき・沖の警告 */
  function wade(dt) {
    const w = waterAt(game, actor.pos.x, actor.pos.z); wadeD = w == null ? 0 : Math.max(0, w - actor.pos.y); let k = 0; if (wadeD > 0.3) { game.world?.waterFlowAt?.(actor.pos.x, actor.pos.z, flowV); const s = Math.hypot(flowV.x, flowV.z); k = swimK ? 0.85 : clamp((wadeD - 0.35) / 0.7, 0, 1) * clamp(s / 1.2, 0, 1) * 0.55; } drift.x = damp(drift.x, flowV.x * k, 4, dt); drift.z = damp(drift.z, flowV.z * k, 4, dt);
    const v = Math.hypot(hv.x, hv.z); if (!swimK && wadeD > 0.12 && api.grounded && v > 1 && (wadeT -= dt) < 0) { wadeT = 0.62 / v; _a.copy(actor.pos).setY(w + 0.02); fwdOf(curH, _b); game.fx?.burst?.('spray', _a, { scale: clamp(v / 9, 0.2, 0.9), dir: _b }); }
    outT -= dt; if (swimK && actor.pos.z > 484 && outT < 0) { outT = 14; game.ui?.subtitle?.(R.pick(['沖はだめだ。[[波に戻される]]。', 'この先は[[海の縄張り]]だ。帰るぞ。']), { who: 'ウメ', sec: 2.6, priority: 2 }); }
  }
  function swimming(dt) { const w = waterAt(game, actor.pos.x, actor.pos.z); const dep = w == null ? -1 : w - actor.pos.y; const was = swimK; swimK = dep > (was ? 0.85 : 1.05); if (swimK && !was) { fallV = 0; _a.copy(actor.pos).setY(w); game.fx?.burst?.('water', _a, { scale: clamp(-vy / 6, 0.6, 2) }); game.audio?.play?.('splash', { pos: actor.pos }); if (vy < -4) vy *= 0.35; api.crouching = false; } if (swimK) { const tgt = w - 1.12; vy = damp(vy, clamp((tgt - actor.pos.y) * 3.5, -2, 2.4), 5, dt); if (Math.hypot(hv.x, hv.z) > 0.8 && (stepD += dt) > 0.35) { stepD = 0; _a.copy(actor.pos).setY(w); game.fx?.burst?.('water', _a, { scale: 0.3 }); } } api.swimming = swimK; return swimK; }
  function startRoll(mx, my, mag, cy) { api.mode = 'roll'; api.modeT = 0; api.stamina -= 12; if (mag > 0.1) { fwdOf(cy, _a); rightOf(cy, _b); actor.heading = curH = headingOf(_a.x * my + _b.x * mx, _a.z * my + _b.z * mx); } loco = false; api.rollD = clamp(api.character.oneShot?.('roll', { speed: 1.25 }) || 0.7, 0.45, 0.75); game.audio?.play?.('cloth', { pos: actor.pos }); }
  function move(dt, sw) {
    if (api.mode === 'exit' || api.mode === 'getup') { hv.multiplyScalar(Math.exp(-8 * dt)); }
    if (settle > 0) { settle--; vy = 0; syncBody(); return; } if (dt < 1e-5) return; const wasG = api.grounded && vy <= 0; if (!sw) { if (wasG) vy = 0; else vy = Math.max(-45, vy - TUNE.gravity * dt); }
    _c.set((hv.x + drift.x) * dt, vy * dt, (hv.z + drift.z) * dt); ctrl.computeColliderMovement(api.collider, _c, P.R.QueryFilterFlags.EXCLUDE_SENSORS, api.kccGroups); const m = ctrl.computedMovement(); actor.pos.x += m.x; actor.pos.z += m.z; actor.pos.y += wasG && !sw ? Math.max(0, m.y) : m.y; if (vy > 0 && m.y < vy * dt * 0.3) vy = 0;
    // 床さがし: 中央の光線＋細い球（縁に立てるように）
    let g = false, slope = 1, fy = -1e9; const up = 0.8, reach = up + (wasG ? 0.45 : 0.02), py = actor.pos.y; if (vy <= 0.05) {
      _b.set(actor.pos.x, py + up, actor.pos.z); const h = P.raycast(_b, DOWN, reach + 0.3, { groups: api.kccGroups, exclude: api.collider }); if (h && h.dist > 0.001) { fy = h.point.y; slope = h.normal.y; if (slope < 0.52) { _d.copy(h.normal).setY(0); } }
      if (fy < py - 0.12) { const h2 = P.world.castShape(_b, IDQ, DOWN, api._foot ||= new P.R.Ball(0.17), 0, reach, true, P.R.QueryFilterFlags.EXCLUDE_SENSORS, api.kccGroups, api.collider); if (h2) { const t = h2.time_of_impact ?? h2.timeOfImpact; if (t > 0.001) { const y2 = _b.y - t - 0.17; if (y2 > fy + 0.02) { fy = y2; slope = 1; } } } }
      if (slope < 0.52 && fy > -1e8 && fy >= py - 0.2) { hv.x += _d.x * 14 * dt; hv.z += _d.z * 14 * dt; if (fy > py) actor.pos.y = fy; }   // 急斜面は滑る
      else if (fy >= py - (wasG ? 0.45 : 0.02) - (vy < 0 ? -vy * dt * 0.2 : 0) && fy < py + 0.6) { g = true; actor.pos.y = fy; }
    }
    if (sw) { g = false; }
    const gy = heightAt(game, actor.pos.x, actor.pos.z); if (actor.pos.y < gy - 1.5 && !game.world?.isIndoors?.(actor.pos)) { actor.pos.y = gy + 0.05; vy = 0; hardSync(); }
    const mv = Math.hypot(m.x, m.z) / dt, want = Math.hypot(hv.x, hv.z); if (want > 0.5 && mv < want * 0.6) { const k = Math.max(mv / want, 0); if (want > 7.2 && k < 0.25 && bumpT <= 0 && wallAhead()) { bumpT = 1; game.cam?.shake?.(0.25, 0.2); game.audio?.play?.('body_hit', { pos: actor.pos }); fwdOf(curH, _a).multiplyScalar(-3.4).setY(2.2); api.takeHit({ dmg: 4, dir: _a.clone().normalize(), force: 4.1, type: 'fall', weapon: 'wall', from: null, ragdoll: true }); game.ui?.subtitle?.(R.pick(['……そこに[[壁]]があったか。', '誰だ、ここに[[家]]を建てたのは。', '前は見とる。[[見とって]]これだ。']), { who: 'ウメ', sec: 2.4, priority: 1 }); return; } hv.multiplyScalar(0.35 + 0.65 * k); } if (bumpT > 0) bumpT -= dt;
    // 岩のすき間などで宙づりになったら、最後に立てた場所へ戻す
    if (g || sw || m.x * m.x + m.y * m.y + m.z * m.z > 1e-4 * dt) hangT = 0; else if ((hangT += dt) > 0.8 && safeN) { hangT = 0; actor.pos.copy(safe[safeN > 1 && game.time.t - safeT < 4 ? 1 : 0]); safeT = game.time.t; vy = fallV = 0; hv.set(0, 0, 0); hardSync(); }
    if (g && slope > 0.7 && (footT += dt) > 0.6) { footT = 0; if (safeN < 2 || safe[0].distanceToSquared(actor.pos) > 4) { safe[1].copy(safe[0]); safe[0].copy(actor.pos); safeN++; } } else if (!g) footT = 0;
    if (!sw && !g) { if (wasG) vy = Math.min(vy, 0); airT += dt; fallV = Math.min(fallV, vy); coyote -= dt; api.grounded = false; }
    else { if (!api.grounded && g) land(); if (g) { vy = 0; api.grounded = true; coyote = 0.11; } airT = 0; fallV = 0; }
    syncBody();
  }
  const hardSync = () => syncBody(true), wallAhead = () => { fwdOf(headingOf(hv.x, hv.z), _a); _b.copy(actor.pos).y += 0.95; const h = P.raycast(_b, _a, 0.7, { groups: P.G.RAY_SOLID, exclude: api.collider }); return !!h && Math.abs(h.normal.y) < 0.4 && h.normal.x * _a.x + h.normal.z * _a.z < -0.75; };
  function land() {
    const s = -fallV; api.jumped = false; vy = 0; if (api._anim === 'fall') api._anim = null; if (s > 15.5) { api.takeHit({ dmg: Math.min(95, (s - 13) * 7), dir: _a.set(hv.x, -1, hv.z).normalize().clone(), force: 4, type: 'fall', from: null, weapon: 'fall', ragdoll: true }); game.audio?.play?.('body_hit', { pos: actor.pos }); game.cam?.shake?.(0.6, 0.3); } else if (s > 11) { api.takeHit({ dmg: (s - 10) * 4, dir: DOWN, force: 1, type: 'fall', from: null, weapon: 'fall', soft: true }); api.mode = 'roll'; api.modeT = 0; api.rollD = 0.6; loco = false; api.character.oneShot?.('roll', { speed: 1.2 }); } else if (s > 6.5) { loco = false; api.character.oneShot?.('land', { speed: 1.4 }); hv.multiplyScalar(0.7); game.audio?.play?.('land', { pos: actor.pos }); }
    if (s > 6) { _a.copy(actor.pos).y += 0.05; game.fx?.burst?.('dust', _a, { scale: clamp(s / 14, 0.4, 1.2) }); }
  }
  function pushPeople(dt, on) {
    const L = game.actors?.query?.(actor.pos.x, actor.pos.z, 0.6, null, _out); if (!L) return; const sp = Math.hypot(hv.x, hv.z);
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (a === actor || a.kind === 'vehicle' || a.kind === 'prop' || a.down || a.inVehicle || Math.abs(a.pos.y - actor.pos.y) > 1.2) continue; let dx = actor.pos.x - a.pos.x, dz = actor.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = a.radius + actor.radius; if (d > m || d < 1e-4) continue; dx /= d; dz /= d;
      if (sp > 6.6 && on && a.kind !== 'animal' && -(hv.x * dx + hv.z * dz) > sp * 0.6 && !(a._tkT > game.time.t)) { a._tkT = game.time.t + 1; a.takeHit?.({ dmg: 9, dir: _a.set(hv.x, sp * 0.3, hv.z).normalize().clone(), force: 6.5, from: actor, weapon: 'tackle', type: 'blunt', ragdoll: true }); game.events.emit('crime', { type: a.kind === 'police' ? 'police' : 'assault', pos: actor.pos, severity: a.kind === 'police' ? 3 : 1, by: actor, victim: a }); hv.multiplyScalar(0.55); game.cam?.shake?.(0.18, 0.15); game.combat?.hitstop?.(4); game.audio?.play?.('body_hit', { pos: actor.pos }); continue; }
      const k = (m - d) * 0.5; _c.set(dx * k, 0, dz * k); actor.pos.x += _c.x; actor.pos.z += _c.z; a.push?.(-dx * k, -dz * k); }
  }
  function ragdoll(dt) {
    const ch = api.character, rp = ch.ragdollPos; if (rp && ch.setRagdoll) { _a.copy(rp).sub(actor.pos); actor.vel.copy(_a).multiplyScalar(dt > 1e-5 ? 1 / dt : 0).clampLength(0, 30); actor.pos.copy(rp); const gy = heightAt(game, actor.pos.x, actor.pos.z); if (actor.pos.y < gy - 3) actor.pos.y = gy; } hv.set(0, 0, 0); vy = 0;
    const s = api._rv = damp(api._rv ?? 9, actor.vel.length(), 6, dt);
    if (api.mode === 'ko') { koT += dt; const T = 3.4; if (koT > T && !api._respawning) { if (api.noAutoRespawn) return; api._respawning = true; const go = () => { api.respawn('ko'); api._respawning = false; game.events.emit('player:clinic', {}); game.ui?.fade?.(0, 0.8); }; const f = game.ui?.fade?.(1, 0.6); if (f?.then && !game.params.test) f.then(go); else go(); } return; }
    if (api.modeT > api.ragMin && (s < 0.7 || api.modeT > 4.5)) getup();
  }
  function getup() {
    const ch = api.character; const w = waterAt(game, actor.pos.x, actor.pos.z); ch.setRagdoll?.(false); _b.copy(actor.pos); _b.y += 0.9; const h = P.raycast(_b, DOWN, 3, { groups: P.G.RAY_SOLID, exclude: api.collider }); actor.pos.y = h ? h.point.y + 0.02 : heightAt(game, _b.x, _b.z) + 0.02; cur.copy(actor.pos); prev.copy(cur); prevH = curH; ch.setExpression?.('surprise', 0); if (w != null && w - actor.pos.y > 1) { api.mode = 'foot'; actor.down = false; api.collider.setEnabled(true); hardSync(); return; } api.mode = 'getup'; api.modeT = 0; loco = false; api.getupD = clamp((ch.oneShot?.('getup', { fade: 0.25, speed: 1.35 }) || 1.1) * 0.92, 0.5, 1.7); api.grounded = true; api.invuln = 1.2; hardSync();
  }
  function drive(dt, I, on) {
    const v = api.vehicle; if (!v) { api.mode = 'foot'; return; } api.boostStam = false; if (!on) { if (game.state === 'cutscene' || !api.control) v.setControls({ brake: 1, hold: true }); return; }
    const c = api._ctl ||= {}; c.steer = I.axis('moveX'); c.throttle = I.axis('throttle'); c.brake = I.axis('brake'); c.handbrake = I.down('handbrake') && !v.def.jump; c.boost = false;
    if (I.down('sprint') && v.def.boost) { const B = v.def.boost; if (B.stamina) { if (api.stamina > 0 && !api.exhausted && c.throttle > 0) { c.boost = true; api.boostStam = true; api.stamina = Math.max(0, api.stamina - B.stamina * dt); if (api.stamina <= 0) api.exhausted = true; } } else c.boost = true; }
    if (v.boosting && !api._b0) { game.audio?.play?.('boost', { pos: v.actor.pos }); game.cam?.shake?.(0.35, 0.3); } api._b0 = v.boosting;
    if (v.def.jump && I.pressed('jump')) v.jump(); v.setControls(c); v.horn(I.down('horn')); if (I.pressed('horn') && v.def.siren && I.down('sprint')) v.siren(!v.sirenOn); else if (I.pressed('crouch') && v.def.siren) v.siren(!v.sirenOn); if (I.pressed('radio')) game.audio?.radio?.('next');
    if (I.pressed('enter') && api.modeT > 0.4) { const sp = Math.abs(v.speed); if (sp > 6.5) { const side = Math.sign(v.seatPos[0].x || -1); _d.copy(v.actor.vel).multiplyScalar(0.72); _d.x += v.rig.left.x * side * 3.6; _d.z += v.rig.left.z * side * 3.6; _d.y = 2.4; v.exit(api, { force: _d.clone() }); game.ui?.subtitle?.(R.pick(['[[途中下車]]だ。', '止まるのを待つ歳じゃねえ。']), { who: 'ウメ', sec: 1.8, priority: 1 }); } else { v.exit(api); if (v.def.style === 'car' && !/senior/.test(v.type)) game.audio?.play?.('door_close', { pos: actor.pos }); } }
  }
  function lateUpdate(dt) {
    if (api.vehicle) { cur.copy(actor.pos); curH = actor.heading; } idleT = api.speed < 0.1 ? idleT + dt : 0; api.character.update?.(dt);
  }
  function roll(dt, I, on) { const k = clamp(api.modeT / api.rollD, 0, 1); fwdOf(curH, hv).multiplyScalar(6.4 * (1 - k * k * 0.72)); move(dt, false); if (api.modeT >= api.rollD && api.mode === 'roll') { api.mode = 'foot'; loco = false; } if (on && I.pressed('jump')) jbuf = 0.14; }
  function frame(al) {
    const ch = api.character, r = ch?.root; if (!r || api.vehicle) return; if (api.mode === 'ragdoll' || api.mode === 'ko') return; if (r.parent !== game.scene) game.scene.add(r); r.position.lerpVectors(prev, cur, al); r.rotation.set(0, prevH + wrap(curH - prevH) * al, 0);
  }
  void approach; game.player = api; return api;
};
