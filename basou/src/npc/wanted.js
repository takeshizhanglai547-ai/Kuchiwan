// 手配度。game.wanted {level,heat,seen,progress,searchPos,searchR,reporting,witnessText,units,add,set,clear}
// 目撃または通報された罪だけが熱になる。警察が直接見ていれば即時。
import * as THREE from 'three';
import { WantedCore, witnessDecision, CrimeDedup, RESPONSE, HEAT } from './wanted_core.js';
import { PoliceForce } from './police.js';
import { Heli } from './heli.js';
const V = THREE.Vector3, _a = new V(), _b = new V(), _d = new V(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LOUD = { shoot: 80, police: 0 }, NAMES = { assault: '暴行', theft: '窃盗', carjack: '車両強奪', property: '器物損壊', shoot: '発砲', hitrun: 'ひき逃げ未遂', police: '公務執行妨害', trespass: '不法侵入' };

export default (game) => {
  const core = new WantedCore(), dedup = new CrimeDedup(); let force, heli, rng, t = 0, senseT = 0, resistT = 0, arrestAt = -99, busy = null, crouchT = 0, lastVeh = null, vehHidden = 0, bars = [], offs = [], flashT = 0;
  const api = {
    name: 'wanted', order: 170, core, busyArrest: false, nearCops: 0, onArrest: null, stats: { arrests: 0, escapes: 0, reports: 0 },
    init() {
      game.wanted = api; rng = game.rng.stream('wanted'); force = api.force = new PoliceForce(game, api); heli = api.heli = new Heli(game); const E = game.events; offs = [E.on('crime', crime), E.on('player:hurt', () => { }), E.on('player:ko', () => { if (core.level) clear('ko'); }), E.on('player:enterVehicle', ({ v }) => { lastVeh = v; if (!core.seen && core.level) vehHidden = 1; }), E.on('player:respawn', () => { for (const u of force.units) if (u.state !== 'dead') u.state = 'leave'; })]; makeBars();
    },
    reset() { core.clear(); force?.reset(); heli?.stop(); t = 0; resistT = 0; busy = null; api.busyArrest = false; vehHidden = 0; arrestAt = -99; dedup.r.length = 0; if (heli) heli.cool = 0; },
    get level() { return core.level; }, get heat() { return core.heat; }, get seen() { return core.level > 0 && core.seen; }, get progress() { return core.progress; }, get searchPos() { return core.last.known ? core.last : null; }, get searchR() { return core.radius; }, get lastKnown() { return core.last; }, get units() { return force?.units || []; }, get arresting() { return clamp(core.arrestT / 1.7, 0, 1); }, get resisting() { return resistT > 0; },
    get reporting() { for (const n of game.npcs?.list || []) if (n.report.active) return true; return false; }, get witnessText() { let b = null; for (const n of game.npcs?.list || []) if (n.report.active && (!b || n.report.progress > b.report.progress)) b = n; return b ? `${b.name || '村人'}が通報中` : null; },
    add(amount, reason, pos) { const p = pos || game.player?.actor?.pos, b = core.level; core.add(amount, p?.x, p?.z); changed(b, reason); return core.level; },
    set(l) { const p = game.player?.actor?.pos, b = core.level; core.set(l, p?.x, p?.z); if (l) core.seen = true; changed(b, 'set'); }, clear() { clear('clear'); },
    reported(n, r) { api.stats.reports++; const b = core.level; core.report(r.sev, r.x, r.z); changed(b, 'report'); game.audio?.play?.('phone_ring'); }, onNpcHit(n, h) { if (n.police && h.from?.kind === 'player') resistT = 9; },
    update, frame, dispose() { offs.forEach((f) => f?.()); },
  };
  function changed(b, reason) { if (core.level !== b) { flashT = 1; if (core.level > b) { force.dirT = Math.min(force.dirT, 0.4); force.shoutT = Math.min(force.shoutT, 2.5); } game.events.emit('wanted', { level: core.level, prev: b, reason }); } }
  function clear(why) { const b = core.level; core.clear(); resistT = 0; if (b) { for (const u of force.units) u.state = 'leave'; game.events.emit('wanted', { level: 0, prev: b, reason: why }); } for (const n of game.npcs?.list || []) if (n.report.active && why !== 'lost') { n.report.stop(); n.hold(n.weapon); } }

  // ---- 罪と目撃
  function sees(n, p, range, y = 1.1) { const q = n.actor.pos, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d > range) return false; if (d > 7) { const h = n.actor.heading; if ((dx * Math.sin(h) + dz * Math.cos(h)) / d < (n.police ? -0.35 : -0.15)) return false; } return los(q.x, q.y + 1.45, q.z, p.x, p.y + y, p.z); }
  function los(ax, ay, az, bx, by, bz) { const P = game.physics; if (!P?.raycast) return true; _a.set(ax, ay, az); _d.set(bx - ax, by - ay, bz - az); const L = _d.length(); if (L < 0.5) return true; _d.multiplyScalar(1 / L); return !P.raycast(_a, _d, L - 0.6, { groups: P.G.RAY_WORLD }); }
  function crime(e) {
    if (!e?.pos || (e.by && e.by.kind !== 'player')) return; if (!dedup.ok(e, t) || api.busyArrest) return; const sev = clamp(Math.round(e.severity || 1), 1, 5), vic = e.victim?.owner, loud = LOUD[e.type] || 0; if (e.type === 'police' || (vic?.police)) resistT = 9; const L = game.npcs?.list || []; let cop = null; const wit = [];
    for (const n of L) { if (n.actor.down || n.mode === 'ragdoll' || n.ally || n.gone || n.mode === 'vehicle' && !n.police) continue; const d = n.actor.pos.distanceTo(e.pos); if (n.police) { if (n === vic || (d < 50 && sees(n, e.pos, 50)) || (loud && d < loud)) cop = cop || n; continue; } if (d > (loud || 32)) continue; if (n === vic || loud && d < loud * 0.7 || sees(n, e.pos, 32)) wit.push([d, n]); }
    if (cop) { const b = core.level; core.report(sev, e.pos.x, e.pos.z); core.seen = true; changed(b, e.type); } else if (core.level && core.seen) { const b = core.level; core.report(sev, e.pos.x, e.pos.z); changed(b, e.type); }
    wit.sort((a, b) => a[0] - b[0]); let rep = 0; for (const n of L) if (n.report.active) rep++; let said = 0;
    for (const [d, n] of wit) {
      if (n.mission || n.behavior === 'attack' || n.behavior === 'script') continue; if (n.report.active) { n.report.bump(sev, e.pos.x, e.pos.z); continue; } if (n === vic && n.behavior !== 'flee' && n.behavior !== 'stare') { if (n.mode !== 'walk') continue; } let k = witnessDecision(n.trait, { severity: sev }, d, rng.next()); if (cop && k === 'report') k = 'stare'; if (k === 'report' && rep >= 3) k = d < 12 ? 'flee' : 'stare'; const c = { from: game.player?.actor };
      if (said < 2 && n.sayT <= 0 && k !== 'ignore' && rng.chance(0.7)) { said++; n.say(game.npcs.lines.pick(e.type === 'theft' && rng.chance(0.4) ? 'daikonLost' : 'witness')); }
      if (k === 'fight') n.react('attack', 18, { target: game.player.actor }); else if (k === 'report') { rep++; if (d < 9) { n.react('flee', 40, c); n.phoneT = 1.6 + rng.next(); n.phoneSev = sev; n.phoneP = { x: e.pos.x, z: e.pos.z }; } else { n.react('stare', 30); n.startReport(sev, e.pos.x, e.pos.z); } } else if (k === 'flee' || k === 'cower') n.react(k, 8 + rng.next() * 6, c); else if (k === 'stare') n.react('stare', 4 + rng.next() * 3);
    }
  }

  // ---- 隠れ具合 0..1
  function hide(p) { const pl = game.player; let h = 0; const v = pl.vehicle; if (!v) { if (game.world?.isIndoors?.(p)) h = 1; const bath = game.data.pois?.pois?.find((q) => q.kind === 'bath' || q.id === 'sento'); if (bath && Math.hypot(bath.x - p.x, bath.z - p.z) < 9) h = Math.max(h, 0.8); if (pl.crouching) { h = Math.max(h, 0.3); const s = game.world?.surfaceAt?.(p.x, p.z); if (s === 'paddy' || s === 'field') h = Math.max(h, 0.85); } } else if (vehHidden) h = Math.max(h, 0.6); return h; }
  function sense() {   // 視認の判定（0.2秒ごと）
    const pl = game.player, p = pl.actor.pos, lv = core.level; if (!lv) return false; const hd = api.hide = hide(p), v = pl.vehicle, sp = v ? Math.abs(v.speed) : pl.speed || 0, night = game.sky?.night ?? 0, y = pl.crouching && !v ? 0.55 : 1.2; let base = (v ? 62 : 46) * (1 - 0.35 * (night > 0.5 ? 1 : 0)) * (1 - hd * 0.82); if (vehHidden && v && !core.seen) base *= sp > 17 ? 0.8 : 0.35; if (sp < 1 && !v) base *= 0.85;
    if (heli.lit(p) && hd < 0.9 && los(heli.pos.x, heli.pos.y - 1, heli.pos.z, p.x, p.y + 1.2, p.z)) return true; for (const u of force.units) for (const n of u.crew) { if (n.gone || n.actor.down) continue; const q = n.actor.pos, d = Math.hypot(q.x - p.x, q.z - p.z); if (d > base) continue; if (d < 4 || (core.seen || Math.cos(Math.atan2(p.x - q.x, p.z - q.z) - n.actor.heading) > (d < 16 ? -0.2 : 0.25)) && los(q.x, q.y + 1.5, q.z, p.x, p.y + y, p.z)) { if (vehHidden && d < 24) vehHidden = 0; return true; } } return false;
  }
  let seen = false, scene = 0, sceneT = 0;
  function arrest() {
    const pl = game.player; api.busyArrest = true; api.stats.arrests++; const lv = core.level, cop = game.npcs.nearest(pl.actor.pos.x, pl.actor.pos.z, 8, (n) => n.police && !n.actor.down); core.arrestT = 0; busy = { t: 0, ph: 0, lv }; if (pl.vehicle) pl.vehicle.exit(pl, { silent: true }); pl.setControl(false); force.slow(false); pl.character?.play?.(pl.character.has?.('arrested') === false ? 'handsup' : 'arrested', { fade: 0.25 }); game.audio?.play?.('cuffs', { pos: pl.actor.pos }); cop?.say(game.npcs.lines.police('arrest'), 0, { force: true }); game.ui?.bigText?.('逮捕'); const S = game.time; if (S.scale !== undefined) S.scale = 0.55; game.events.emit('player:arrested', { level: lv }); api.onArrest?.(lv);
  }
  function arrestSeq(dt) {
    busy.t += dt; const pl = game.player; for (const u of force.units) for (const n of u.crew) if (!n.gone && n.mode === 'walk' && n.d2 < 200) { n.stop(); n.faceT = pl.actor; } if (busy.ph === 0 && busy.t > 1.7) { busy.ph = 1; game.ui?.fade?.(1, 0.6); } else if (busy.ph === 1 && busy.t > 2.6) { busy.ph = 2; game.time.scale = 1; const E = game.economy, fine = Math.min(Math.ceil((E?.yen || 0) * 0.5 / 100) * 100, E?.yen || 0, [0, 500, 1500, 4000, 9000, 18000][busy.lv] || 500); for (const u of force.units.slice()) force.removeUnit(u); clear('arrest'); heli.stop(); if (fine) E?.add?.(-fine, 'fine'); pl.respawn?.('arrested'); pl.setControl(true); game.sky?.setHour?.(((game.sky.hour ?? 10) + 2) % 24); game.ui?.fade?.(0, 0.8); game.ui?.subtitle?.(fine ? `反省文三枚と、[[${fine.toLocaleString('ja-JP')}円]]。茶は出た。` : '反省文三枚。金がないので、[[茶だけ出た]]。', { who: 'ウメ', sec: 4.5, priority: 4 }); busy = null; api.busyArrest = false; arrestAt = t; }
  }
  function update(dt) {
    t += dt; if (!game.player?.actor || !game.npcs) return; if (busy) { arrestSeq(dt); return; } const pl = game.player, p = pl.actor.pos; if (resistT > 0) resistT -= dt; if (pl.vehicle && Math.abs(pl.vehicle.speed) > 7) resistT = Math.max(resistT, 0.5);
    // 逃げながらの通報（少し離れてから電話を出す）
    for (const n of game.npcs.list) if (n.phoneT > 0 && !n.actor.down && n.mode === 'walk' && (n.phoneT -= dt) <= 0) { if (n.d2 > 70) { n.react('stare', 30); n.startReport(n.phoneSev, n.phoneP.x, n.phoneP.z); } else n.phoneT = 0.7; } else if (n.actor.down) n.phoneT = 0;
    if ((senseT -= dt) <= 0) { senseT = 0.2; seen = sense(); }
    if (core.seen) scene = 0; else if (core.level && !scene && ((sceneT += dt) > 45 || force.onScene)) scene = 1; if (!core.level || scene) sceneT = 0; const b = core.level, r = core.tick(scene || seen ? dt : dt * 0.3, seen, p.x, p.z, api.hide || 0); if (r === 'lost') { api.stats.escapes++; core.clear(); core.level = b; const k = b; clear('lost'); void k; const n = game.npcs.nearest(p.x, p.z, 60, (q) => q.police && !q.actor.down); n?.say(game.npcs.lines.police('lost'), 0, { force: true, far: 60 }); vehHidden = 0; }
    if (core.level && !pl.vehicle && core.seen) vehHidden = 0; force.update(dt); heli.update(dt, RESPONSE[core.level].heli > 0, core, pl.actor);
    if (core.level && core.arrestTick(dt, pl.invuln > 0 || pl.down && core.level > 0 && false ? 0 : api.nearCops, Math.hypot(pl.actor.vel.x, pl.actor.vel.z), resistT > 0 && !pl.actor.down) && t - arrestAt > 6) arrest(); api.nearCops *= Math.exp(-7 * dt); if (api.nearCops < 0.05) api.nearCops = 0;
    void HEAT; void crouchT; void lastVeh; void flashT; void NAMES;
  }
  // ---- 通報バー（頭上）
  function makeBars() { for (let i = 0; i < 4; i++) { const c = document.createElement('canvas'); c.width = 128; c.height = 48; const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.renderOrder = 50; s.visible = false; game.scene.add(s); bars.push({ s, c, tx, v: -1 }); } }
  function draw(b, k) { const q = Math.round(k * 40); if (q === b.v) return; b.v = q; const x = b.c.getContext('2d'); x.clearRect(0, 0, 128, 48); x.fillStyle = 'rgba(12,12,14,.78)'; x.beginPath(); x.roundRect(2, 6, 124, 36, 9); x.fill(); x.fillStyle = k > 0.7 ? '#ff4a3d' : '#ffc23d'; x.beginPath(); x.roundRect(38, 18, 80 * Math.max(0.04, k), 12, 4); x.fill(); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2; x.beginPath(); x.roundRect(38, 18, 80, 12, 4); x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.arc(24, 17, 12, 0.6, 2.2); x.stroke(); x.beginPath(); x.moveTo(13, 27); x.lineTo(15, 31); x.moveTo(33, 27); x.lineTo(32, 31); x.stroke(); b.tx.needsUpdate = true; }
  function frame() { let i = 0; const cam = game.camera; for (const n of game.npcs?.list || []) { if (!n.report.active || i >= bars.length) continue; const b = bars[i++], r = n.character.root.position; _b.set(r.x, r.y + (n.actor.height || 1.6) + 0.42, r.z); const d = _b.distanceTo(cam.position); if (d > 95) { b.s.visible = false; continue; } b.s.visible = true; b.s.position.copy(_b); const k = clamp(d * 0.075, 0.55, 5); b.s.scale.set(k, k * 0.375, 1); draw(b, n.report.progress); } for (; i < bars.length; i++) bars[i].s.visible = false; }
  game.wanted = api; return api;
};
