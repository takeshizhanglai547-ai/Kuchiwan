// 住民システム。game.npcs
//   spawn(archetype,{x,z,heading,name,seed,behavior,persistent,vehicle,weapon,trait,ally}) / despawn(n) / list / nearest(x,z,r,filter) / alarm(pos,r,kind)
//   callKiyo() / dismissKiyo() / kiyo … 相棒。souls … 名前付き村人の生活（遠くでは計算だけ、近づくと実体化）
import * as THREE from 'three';
import { loadCharacterClass, FallbackCharacter } from '../player/charfallback.js';
import { heightAt } from '../player/util.js';
import { NPC, ACTS } from './npc.js';
import { RoadNav, NavGrid, Track, walkRoute, resolvePlace, slotAt, offsetPolyline } from './nav.js';
import { Lines } from './lines.js';
const HIDDEN = new Set(['indoor', 'sleep', 'bath', 'drivebus', 'drivegarbage']);
const ACT_OF = { home: 'stand', sit: 'sit', taiso: 'taiso', garden: 'farm', laundry: 'work', shopfront: 'stand', shopkeeper: null, chat: 'gossip', police: null, vendor: null, work: 'work', wait: 'wait', guard: null, dance: null, pray: 'pray', sweep: 'sweep', spectator: 'watch', bookie: 'phone', gateball: 'gateball', gomi: 'gossip', worker: 'work', farm: 'farm' };
const HOURS = { farm: [5, 17.5], garden: [6, 17], laundry: [7, 11], shopfront: [9, 18.5], home: [6, 19], sit: [8, 18], taiso: [5.8, 7.4], chat: [7, 20.5], spectator: [9, 17.5], bookie: [9, 17], gateball: [8, 17], worker: [7.5, 18], work: [8, 18], wait: [6, 20], pray: [6, 17], sweep: [6, 10], gomi: [6, 8.5] };
const HOME_ACTS = ['stand', 'sweep', 'work', 'phone', 'stand', 'sweep'];
export const curve = (a, h) => { let v = a[a.length - 1][1]; for (let i = 0; i < a.length; i++) if (a[i][0] <= h) v = a[i][1]; return v; };

export default (game) => {
  const list = [], pool = new Map(), queue = [], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), last = new THREE.Vector3(1e9, 0, 0), _p = {}, _o = [];
  let C = null, souls = [], scenes = [], soulI = 0, ambT = 0, greetT = 3, instant = 0, spots = [], benches = [], prewarm = [], poolN = 0, missionAt = -1e9, chatT = 20, warmT = 0, warm = 0;
  const api = {
    name: 'npcs', order: 150, list, game, seq: 0, time: 0, data: null, grid: null, nav: null, lines: null, kiyo: null, souls: null, stats: { unstick: 0, paths: 0, failed: 0, spawned: 0 }, NPC,
    async init() {
      game.npcs = api; api.game = game; api.data = game.data.npcs || { villagers: [], lines: {}, police: {}, kiyo: null, ambient: { base: [[0, 0]], zones: [], archetypes: ['jiji'] } }; api.rng = game.rng.stream('npc'); api.lines = new Lines(api.data, game.rng.stream('npc_lines'));
      const w = game.data.world; api.nav = new RoadNav(w?.roads?.length ? { roads: w.roads } : game.data.roads); api.pois = game.data.pois?.pois || []; api.grid = makeGrid(); C = await loadCharacterClass(game);
      spots = (w?.npcSpots || []).filter((s) => ACT_OF[s.kind]).map((s, i) => ({ ...s, act: s.kind === 'home' || s.kind === 'shopfront' ? HOME_ACTS[(i * 5 + (s.x | 0)) % 6 < 0 ? 0 : (i * 5 + Math.abs(s.x | 0)) % 6] : ACT_OF[s.kind], used: null })); benches = (w?.instances?.bench || []).map((b) => ({ x: b[0], z: b[2], heading: b[3] || 0, used: null }));
      scenes = api.scenes = (api.data.ambient?.scenes || []).map((s) => ({ s, on: [], next: 0 }));
      souls = api.souls = api.data.villagers.map((v, i) => ({ v, i, slot: null, x: 0, z: 0, heading: 0, track: null, s: 0, npc: null, hidden: true, place: {}, busy: false }));
      const E = game.events; E.on('mission:pass', () => { missionAt = api.time; }); E.on('actor:down', (e) => onDown(e));
      E.on('vehicle:crash', (e) => { if (e.dv > 4) api.alarm(e.pos, 16, 'crash'); });
    },
    reset() { for (const n of list.slice()) api.despawn(n); queue.length = 0; api.kiyo = null; for (const s of spots) s.used = null; for (const b of benches) b.used = null; for (const s of scenes) { s.on.length = 0; s.next = 0; } for (const s of souls) { s.npc = null; s.slot = null; s.track = null; } instant = 2; last.set(1e9, 0, 0); api.time = 0; missionAt = -1e9; soulI = 0; },
    get cap() { return game.settings.quality === 'low' ? 15 : 28; },
    get active() { return list.length; },
    acquire(arch, seed, variant) {
      const k = `${arch}|${seed}|${variant ?? ''}`, l = pool.get(k); if (l?.length) { poolN--; const c = l.pop(); c.root.visible = true; return c; } let c; try { c = new C(game, arch, { seed, variant }); } catch (e) { if (!api._warned) { api._warned = true; console.warn('[npcs] character fallback:', e?.message || e); } c = new FallbackCharacter(game, arch, { seed }); } c._key = k; return c;
    },
    release(n) { const c = n.character; c.root.removeFromParent(); c.root.visible = false; c.root.scale.setScalar(1); if (poolN < 14 && c._key) { let l = pool.get(c._key); if (!l) pool.set(c._key, l = []); l.push(c); poolN++; } else c.dispose?.(); },
    spawn(arch, o = {}) {
      if (list.length >= api.cap + 4 || (list.length >= api.cap && !dropAmbient())) { if (!o.persistent) return null; } if (o.villager && !o.villagerData) o.villagerData = o.villager === 'kiyo' ? api.data.kiyo : api.data.villagers.find((v) => v.id === o.villager) || null; if (o.villager === 'kiyo') o.ally = true;
      const n = new NPC(api, arch || 'jiji', o); list.push(n); api.stats.spawned++; const pl = game.player?.actor?.pos; n.d2 = pl ? n.actor.pos.distanceToSquared(pl) : 0; if (o.vehicle) n.enterVehicle(o.vehicle); return n;
    },
    despawn(n) { if (!n || n.gone) return; const i = list.indexOf(n); if (i >= 0) list.splice(i, 1); if (n.spot) n.spot.used = null; if (n.soul) { n.soul.npc = null; n.soul.x = n.actor.pos.x; n.soul.z = n.actor.pos.z; n.soul.track = null; n.soul.arrived = false; } if (n === api.kiyo) api.kiyo = null; n.dispose(); },
    nearest(x, z, r = 30, f = null) { let b = null, bd = r * r; for (const n of list) { const d = (n.actor.pos.x - x) ** 2 + (n.actor.pos.z - z) ** 2; if (d < bd && (!f || f(n))) { bd = d; b = n; } } return b; },
    nearNpc(n, r) { let b = null, bd = r * r; for (const o of list) { if (o === n || o.actor.down || o.mode !== 'walk' || o.speed > 0.4 || o.police) continue; const d = o.actor.pos.distanceToSquared(n.actor.pos); if (d < bd) { bd = d; b = o; } } return b; },
    inView(p, r = 1.2) { sph.center.set(p.x, (p.y ?? heightAt(game, p.x, p.z)) + 1, p.z); sph.radius = r; return fr.intersectsSphere(sph); },
    requestPath(n, x, z) { for (const q of queue) if (q.n === n) { q.x = x; q.z = z; return; } queue.push({ n, x, z }); },
    /** 物音・銃声・爆発 */
    alarm(pos, r = 30, kind = 'noise') {
      game.traffic?.alarm?.(pos, r, kind); game.animals?.alarm?.(pos, r, kind); const loud = kind === 'shot' || kind === 'explosion';
      for (const n of list) { if (n.actor.down || n.mode !== 'walk' || n.ally || n.police || n.behavior === 'attack' || n.behavior === 'script' || n.mission || n.report.active) continue; const d = n.actor.pos.distanceTo(pos); if (d > r) continue; if (loud) { const k = api.rng.next(); if (n.trait.strong && k < 0.6) { n.react('stare', 5); n.faceT = { pos: pos.clone() }; } else n.react(k > 0.82 ? 'cower' : 'flee', 9 + k * 8, { from: { pos: pos.clone() } }); } else if (d < r * 0.8 && n.behavior !== 'flee') { n.react('stare', 3.5); n.faceT = { pos: pos.clone() }; } }
    },
    // ---- 相棒キヨ
    callKiyo() {
      if (api.kiyo && !api.kiyo.gone) { api.kiyo.follow(game.player?.actor, { dist: 2.2 }); return api.kiyo; } const p = game.player?.actor?.pos; if (!p) return null; const q = hiddenSpot(p, 18, 42) || { x: p.x - 6, z: p.z - 6 }, d = api.data.kiyo; const old = souls.find((s) => s.npc?.villager?.id === 'kiyo'); void old;
      const n = api.kiyo = api.spawn(d?.archetype || 'kiyo', { x: q.x, z: q.z, name: d?.name || 'キヨ', seed: d?.seed ?? 7, villagerData: d, persistent: true, ally: true, behavior: 'follow', bo: { dist: 2.2 }, faction: 'player', runSpeed: 8.8 }); if (!n) return null; n.actor.maxHp = n.actor.hp = d?.trait?.hp || 300; n.setWeapon('umbrella'); n.say(api.lines.from(d?.lines?.call), 0, { force: true, far: 80 }); return n;
    },
    dismissKiyo() { const k = api.kiyo; if (!k) return; k.say(api.lines.from(api.data.kiyo?.lines?.dismiss), 0, { force: true, far: 40 }); k.leaving = true; if (k.vehicle) k.leaveVehicle(); const h = resolvePlace(api.data.kiyo.home, api.pois); k.setBehavior('script'); k.goTo(h.x, h.z); },
    get companion() { return api.kiyo; }, callCompanion() { return api.callKiyo(); }, dismissCompanion() { api.dismissKiyo(); },
    strollTarget(n) {
      const p = n.actor.pos; for (let i = 0; i < 4; i++) { const pl = game.player?.actor?.pos, away = n.ambient && pl && n.d2 > 2100, a = away ? Math.atan2(pl.x - p.x, pl.z - p.z) + api.rng.sym(0.8) : api.rng.next() * 6.283, r = api.rng.range(18, 55), q = api.nav.nearest(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, _p); const s = (api.rng.chance(0.5) ? 1 : -1) * (q.width / 2 - 0.5), x = q.x + Math.cos(q.heading) * s, z = q.z - Math.sin(q.heading) * s; if (api.grid.free(x, z) && Math.hypot(x - p.x, z - p.z) > 8) return { x, z }; } return null;
    },
    routineTick, onReported(n, r) { game.wanted?.reported?.(n, r); if (!n.mission) n.react('flee', 8, { slow: true }); }, onHit(n, h) { game.wanted?.onNpcHit?.(n, h); },
    onBump(n, hard) { if (n.cd.bump > api.time || n.actor.down || n.behavior === 'attack' || n.behavior === 'flee') return; n.cd.bump = api.time + 2.5; n.bumps = (n.bumpAt > api.time - 14 ? n.bumps || 0 : 0) + 1; n.bumpAt = api.time; n.faceT = game.player?.actor; if (n.ally) return; if (n.trait.strong && n.bumps > 3 && !n.mission && !n.police) { n.react('attack', 20, { target: game.player.actor }); n.say(api.lines.pick('fight'), 0, { force: true }); } else n.say(api.lines.pick('bumped'), 0, { force: hard }); },
    onNpcExit(n, v, force) { if (n.gone) return; if (n.isDriver && n.behavior === 'script' && !n.mission) { n.isDriver = false; n.ambient = true; n.persistent = false; n.base = { b: 'wander', o: {} }; n.setBehavior('wander'); } if (!force || n.ally) return; n.cd.jack = api.time + 2.4; n.jackedBy = v; },
    update, frame, dispose() { for (const n of list.slice()) api.despawn(n); },
  };

  function makeGrid() {
    const P = game.physics; if (!P?.world) return new NavGrid(() => false); const R = P.R, G = P.G, cap = new R.Capsule(0.45, 0.3), box = {}, q = { x: 0, y: 0, z: 0, w: 1 }, v = { x: 0, y: 0, z: 0 }; const solid = (c) => { const t = P.userData(c)?.tag; return !(typeof t === 'string' && /terrain|ground|heightfield|road|floor|bridge/i.test(t)) && !(c.shapeType && c.shapeType() === R.ShapeType.HeightField) && !c.parent()?.isDynamic?.(); };
    const hit = (x, y, z, sh) => { v.x = x; v.y = y; v.z = z; return P.world.intersectionWithShape(v, q, sh, R.QueryFilterFlags.EXCLUDE_SENSORS | R.QueryFilterFlags.EXCLUDE_DYNAMIC, G.RAY_WORLD, undefined, undefined, solid) != null; };
    const wet = (x, z) => { const s = game.world?.surfaceAt?.(x, z); if (s === 'water') return true; if (s === 'paddy') return false; const h = game.world?.waterHeightAt?.(x, z); return h != null && h - heightAt(game, x, z) > 0.55; };
    const cost = (x, z) => { const s = game.world?.surfaceAt?.(x, z); return s === 'paddy' ? 3.2 : s === 'field' ? 1.8 : s === 'rock' ? 2 : s === 'grass' ? 1.25 : 1; };
    const g = new NavGrid((x, z) => { const y = heightAt(game, x, z); if (wet(x, z)) return true; return hit(x, y + 1.12, z, cap); }, cost);
    // 8x8の大箱で空きを先に判定
    const big = (n) => (box[n] ||= new R.Cuboid(n / 2, 6, n / 2)); const orig = g._build.bind(g);
    g._build = (cx, cz, k) => {
      const c = new Uint8Array(1024), H = g.half; g.built++; for (let bi = 0; bi < 4; bi++) for (let bj = 0; bj < 4; bj++) {
        const x0 = cx * 32 + bi * 8 - H, z0 = cz * 32 + bj * 8 - H, any = hit(x0 + 4, heightAt(game, x0 + 4, z0 + 4) + 2, z0 + 4, big(9));
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x = x0 + i + 0.5, z = z0 + j + 0.5; let b = wet(x, z); if (!b && any) b = hit(x, heightAt(game, x, z) + 1.12, z, cap); c[(bi * 8 + i) * 32 + bj * 8 + j] = b ? 0 : Math.max(1, Math.round(cost(x, z) * 10)); }
      } g.chunks.set(k, c); return c;
    }; void orig; return g;
  }

  function dropAmbient() { let b = null, bd = -1; for (const n of list) if (n.ambient && !n.mission && !n.report.active) { const d = (n.d2 || 0) + (api.inView(n.actor.pos) ? 0 : 1e5); if (d > bd) { bd = d; b = n; } } if (b && (bd > 1e5 || bd > 1600)) { api.despawn(b); return true; } return false; }
  /** 見えない場所を探す */
  function hiddenSpot(p, r0, r1, tries = 10, road = true) {
    for (let i = 0; i < tries; i++) { const a = api.rng.next() * 6.283, r = api.rng.range(r0, r1); let x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (road) { const q = api.nav.nearest(x, z, _p); if (Math.hypot(q.x - p.x, q.z - p.z) < r0 * 0.8 || Math.hypot(q.x - p.x, q.z - p.z) > r1 * 1.12) continue; const s = (api.rng.chance(0.5) ? 1 : -1) * (q.width / 2 - 0.5); x = q.x + Math.cos(q.heading) * s; z = q.z - Math.sin(q.heading) * s; } if (!api.grid.free(x, z)) continue; const y = heightAt(game, x, z); if (!instant && api.inView({ x, y, z }) && !occluded(x, y, z)) continue; return { x, y, z }; } return null;
  }
  api.hiddenSpot = hiddenSpot; const dir = new THREE.Vector3();
  function occluded(x, y, z) { const c = game.camera.position; dir.set(x - c.x, y + 1.1 - c.y, z - c.z); const d = dir.length(); if (d > 170) return true; dir.multiplyScalar(1 / d); const h = game.physics?.raycast?.(c, dir, d - 0.8, { groups: game.physics.G.RAY_WORLD }); return !!h; }
  api.occluded = occluded; api.canAppear = (x, z, minHidden = 10) => { const c = game.player?.actor?.pos; const y = heightAt(game, x, z); if (c && Math.hypot(c.x - x, c.z - z) < minHidden) return false; return instant > 0 || !api.inView({ x, y, z }, 2) || occluded(x, y, z); };

  // ---- 名前付き村人
  function place(s, act, spec) {
    const q = resolvePlace(spec, api.pois, s.place) || { x: 0, z: 0, heading: 0 }; if (act === 'sit') { let b = null, bd = 26 * 26; for (const e of benches) { const d = (e.x - q.x) ** 2 + (e.z - q.z) ** 2 + (e.used && e.used !== s ? 200 : 0); if (d < bd) { bd = d; b = e; } } s.bench = b; } else s.bench = null; const f = api.grid.snap(q.x, q.z, 12); if (f) { q.x = f.x; q.z = f.z; } return q;
  }
  function soulTick(s, dt) {
    const hour = game.sky?.hour ?? 10, sl = slotAt(s.v.routine, hour), n = s.npc; if (n && (n.mission || n.borrowedBy)) return; if (sl !== s.slot) { const first = !s.slot; s.slot = sl; const q = place(s, sl[1], sl[2]); if (first) { s.x = q.x; s.z = q.z; s.track = null; s.arrived = true; } else { s.arrived = false; s.track = null; s.s = 0; if (n) { n.stop(); n.goalSet = false; } else { const r = api.nav.route(s.x, s.z, q.x, q.z); const pts = offsetPolyline(r, (w) => (s.i & 1 ? 1 : -1) * (w / 2 - 0.55)); pts.unshift([s.x, s.z]); pts.push([q.x, q.z]); s.track = new Track(pts); } } }
    const act = s.slot[1]; if (!n) { if (!s.arrived && s.track) { s.s += dt * 1.25; s.track.at(s.s, s); if (s.s >= s.track.len) { s.arrived = true; s.track = null; } } else if (s.arrived && !s.track) { s.x = s.place.x; s.z = s.place.z; } const p = game.player?.actor?.pos; if (!p) return; if (s.arrived && HIDDEN.has(act)) return; const d = Math.hypot(s.x - p.x, s.z - p.z), R = game.settings.quality === 'low' ? 45 : 72; if (d > R || s.koUntil > api.time) return; if (!api.canAppear(s.x, s.z, instant > 0 ? 3 : 14) && d < R - 6) return; const f = api.grid.snap(s.x, s.z, 8); if (!f) return; const m = api.spawn(s.v.archetype, { x: f.x, z: f.z, heading: s.heading, name: s.v.name, seed: s.v.seed, villagerData: s.v, behavior: 'routine' }); if (!m) return; m.soul = s; s.npc = m; m.goalSet = false; return; }
    if (n.gone) { s.npc = null; return; } if (n.d2 > 105 * 105 && !n.persistent && !n.report.active) { s.arrived = s.arrived && HIDDEN.has(act); api.despawn(n); }
  }
  function routineTick(n, dt) {
    const s = n.soul; if (!s) { n.setBehavior('wander'); return; } const act = s.slot?.[1] || 'stand', q = s.place, p = n.actor.pos;
    if (!s.arrived) { if (!n.goalSet) { n.goalSet = true; n.noGrid = false; if (n.seated) { n.seated = false; const f = api.grid.snap(p.x, p.z, 5); if (f) { p.x = f.x; p.z = f.z; } if (s.bench) s.bench.used = null; } n.faceH = null; n.faceT = null; n.goTo(q.x, q.z, { onArrive: (ok) => { if (ok === false && Math.hypot(p.x - q.x, p.z - q.z) > 6) { n.goalSet = false; if (!HIDDEN.has(act) || (n.lost = (n.lost || 0) + 1) < 2) return; n.lost = 0; } s.arrived = true; } }); } else if (n.arrived() && !n.onArrive) n.goalSet = false; return; }
    if (HIDDEN.has(act)) { s.x = q.x; s.z = q.z; const near = n.d2 < 400 && api.inView(p); if (!near || Math.hypot(p.x - q.x, p.z - q.z) < 3) api.despawn(n); else if (n.arrived() && !n.wait) n.goTo(q.x, q.z, { onArrive: () => {} }); return; }
    if (act === 'sit' && s.bench && (!s.bench.used || s.bench.used === s)) { const b = s.bench; if (!n.seated) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < 2.2) { b.used = s; n.seated = true; n.noGrid = true; n.stop(); p.x = b.x + Math.cos(b.heading) * 0.35; p.z = b.z - Math.sin(b.heading) * 0.35; n.actor.heading = n.prevH = b.heading; n.prev.copy(p); n.cur.copy(p); } else if (n.arrived() && !n.wait) { const fx = b.x + Math.sin(b.heading) * 1.2, fz = b.z + Math.cos(b.heading) * 1.2; n.goTo(fx, fz, { onArrive: () => { if (Math.hypot(p.x - b.x, p.z - b.z) > 2.2) s.bench = null; } }); } return; } n.poseClip = 'sit'; n.faceT = null; n.faceH = b.heading; n.speed = 0; if (n.sayT <= 0 && api.rng.chance(0.012)) n.say(api.lines.pick('gossip'), 0, { far: 11 }); return; }
    if (act === 'walk') { n.doAct('walk', dt); return; } _act.x = q.x; _act.z = q.z; _act.heading = act === 'gossip' ? null : q.heading; n.doAct(ACTS[act] ? act : 'stand', dt, _act);
  }
  const _act = { x: 0, z: 0, heading: 0 };

  // ---- 通行人
  function ambient() {
    const A = api.data.ambient, p = game.player?.actor?.pos; if (!p || !A) return; const h = game.sky?.hour ?? 10, low = game.settings.quality === 'low'; let cur = 0;
    for (let i = list.length - 1; i >= 0; i--) { const n = list[i]; if (!n.ambient || n.mission) continue; const seen = n.d2 < 1600 || api.inView(n.actor.pos); if (n.d2 > 110 * 110 || (n.d2 > 88 * 88 && !seen) || (n.spot && !inHours(n.spot.kind, h) && !seen)) { api.despawn(n); continue; } if (n.scene ? h < n.scene.h[0] || h >= n.scene.h[1] : n.spot && !inHours(n.spot.kind, h)) { n.scene = null; if (n.spot) { n.spot.used = null; n.spot = null; n.noGrid = false; } if (CALM.has(n.behavior) || ACTS[n.behavior]) { n.base = { b: 'wander', o: {} }; n.setBehavior('wander'); } } cur++; }
    if (list.length > api.cap) dropAmbient();   // 警察の増援で上限を超えたら遠い通行人から退場
    let z = null, zd = 1e9; for (const q of A.zones) { const o = api.pois.find((k) => k.id === q.poi); if (!o) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < q.r + 35 && d < zd) { zd = d; z = q; } } let want = Math.min(A.max || 14, curve(A.base, h) + (z ? curve(z.n, h) : 0)); if (game.sky?.weather === 'rain') want *= 0.5; if (low) want *= 0.5; if (game.wanted?.level >= 4) want *= 0.4; want = Math.min(want, api.cap - 6 - (list.length - cur)); if (cur > want + 2) { for (const n of list) if (n.ambient && !n.mission && !n.report.active && n.d2 > 400 && !api.inView(n.actor.pos)) { api.despawn(n); break; } } if (cur >= want) return;
    if (scene(p, h, want - cur)) return;
    // 場所つきの人
    if (api.rng.chance(0.62)) {
      _o.length = 0; for (const s of spots) { if (s.used || !inHours(s.kind, h)) continue; const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < (instant > 0 ? 6 : 16) || d > 78) continue; s.d = d; _o.push(s); } for (let i = 0; i < 5 && _o.length; i++) { let s = _o[Math.floor(api.rng.next() * _o.length)]; for (let k = 0; k < 2; k++) { const e = _o[Math.floor(api.rng.next() * _o.length)]; if (e.d < s.d) s = e; } if (!api.canAppear(s.x, s.z, 12)) continue; let x = s.x, z2 = s.z; if (s.act !== 'sit') { const f = api.grid.snap(s.x, s.z, 3); if (!f) continue; x = f.x; z2 = f.z; }
        const arch = s.kind === 'worker' ? 'worker' : s.kind === 'farm' || s.kind === 'gateball' ? api.rng.pick(['jiji', 'baba', 'oyaji']) : api.rng.pick(A.archetypes); const n = mk(arch, x, z2, s.heading, 'idle', { act: s.act, x, z: z2, heading: s.heading, fixed: true }); if (n) { n.spot = s; s.used = n; if (s.act === 'sit') { n.noGrid = true; } if (s.act !== 'sit' && ACTS[s.act]?.roam) { n.base = { b: s.act, o: { x, z: z2, heading: s.heading } }; n.setBehavior(s.act, n.base.o); } } return; }
    }
    if (z && zd > z.r + 20) z = null; const q = hiddenSpot(p, instant > 0 ? 12 : 26, 66); if (!q) return; const n = mk(z?.arch ? api.rng.pick(z.arch) : api.rng.pick(A.archetypes), q.x, q.z, api.rng.next() * 6.28, 'wander', {});
    if (n && want - cur > 1.5 && api.rng.chance(0.38)) { const m = mk(api.rng.pick(A.archetypes), q.x + 0.9, q.z + 0.4, n.heading, 'follow', { target: n.actor, dist: 1.25, side: api.rng.chance(0.5) ? 0.85 : -0.85 }); if (m) m.walkSpeed = 1.5; }
  }
  /** 小芝居の配置（立ち話の輪・掃除・畑）。data ambient.scenes */
  function scene(p, h, room) {
    let b = null, bd = 1e9; for (const c of scenes) { for (let i = c.on.length - 1; i >= 0; i--) if (c.on[i].gone) { c.on.splice(i, 1); c.next = Math.max(c.next, api.time + 25); } const s = c.s; if (c.on.length || c.next > api.time || h < s.h[0] || h >= s.h[1] || s.cast.length > room + 1) continue; const d = Math.hypot(s.at[0] - p.x, s.at[1] - p.z); if (d > 74 || d > bd || !api.canAppear(s.at[0], s.at[1], instant > 0 ? 6 : 14)) continue; b = c; bd = d; }
    if (!b) return false; for (const [arch, act, dx, dz] of b.s.cast) { const f = api.grid.snap(b.s.at[0] + dx, b.s.at[1] + dz, 4); if (!f) continue; const bo = { x: f.x, z: f.z }, n = mk(arch, f.x, f.z, api.rng.next() * 6.28, act, bo); if (n) { n.scene = b.s; b.on.push(n); } } if (!b.on.length) { b.next = api.time + 40; return false; } return true;
  }
  const inHours = (k, h) => { const r = HOURS[k]; return !r || (h >= r[0] && h < r[1]); };
  function mk(arch, x, z, heading, behavior, bo) { const N = api.data.names, f = arch === 'baba' || arch === 'okami' || arch === 'musume', r = api.rng; let name = ''; if (N) for (let i = 0; i < 6; i++) { name = r.pick(N.sei) + r.pick(f ? N.f : N.m); if (!list.some((q) => q.name === name)) break; } const n = api.spawn(arch, { x, z, heading, behavior, bo, ambient: true, seed: 100 + r.int(0, 5), name, trait: { brave: r.next() * 0.7, phone: 0.25 + r.next() * 0.7, nosy: r.next(), strong: (arch === 'jiji' || arch === 'baba') && r.chance(0.22) ? 1 : 0, power: 1 } }); if (n) { if (n.trait.strong) { n.trait.power = 1.7; n.actor.hp = n.actor.maxHp = 150; } if (behavior === 'wander' && r.chance(0.16) && !n.weapon) n.carryItem = 'daikon'; if (n.carryItem) n.hold(n.carryItem); } return n; }
  api.makePerson = mk;

  // ---- 声かけ・よけ
  function social(dt) {
    const pl = game.player; if (!pl?.actor || game.state !== 'play') return; const p = pl.actor.pos, v = pl.vehicle, sp = v ? Math.abs(v.speed) : pl.speed || 0; greetT -= dt;
    if (v && sp > 6) { const vx = v.actor.vel.x / sp, vz = v.actor.vel.z / sp; for (const n of list) { if (n.d2 > 26 * 26 || n.mode !== 'walk' || n.actor.down || n.ally || n.cd.dodge > api.time) continue; const dx = n.actor.pos.x - p.x, dz = n.actor.pos.z - p.z, al = dx * vx + dz * vz, la = dx * -vz + dz * vx; const W = v.def.dims[0] / 2; if (al > 0 && al < sp * 1.15 && Math.abs(la) < W + 0.9) { if (n.trait.strong && n.trait.brave > 0.9 && sp < 12) continue; n.cd.dodge = api.time + 1.3; const s = la >= 0 ? 1 : -1; n.pushV.x += -vz * s * 5.5; n.pushV.z += vx * s * 5.5; n.busyT = 0.5; n.character.oneShot?.('jump', {}); n.nm = true; n.stop(); } else if (n.nm && al < 0 && al > -9) { n.nm = false; n.say(n.police ? api.lines.police('hit') : api.lines.pick('nearMiss'), 0, { force: true }); if (n.report.active || n.behavior === 'attack') continue; if (n.trait.brave < 0.5) n.react('flee', 6, { from: pl.actor }); else n.react('stare', 4); } } }
    if (pl.aiming && /gun|airgun|shotgun|rocket/.test(pl.weapon || '')) { const h = game.cam?.yaw ?? pl.actor.heading; for (const n of list) { if (n.d2 > 15 * 15 || n.actor.down || n.ally || n.police || n.mission || n.mode !== 'walk' || n.cd.aim > api.time || n.behavior === 'attack') continue; const a = Math.atan2(n.actor.pos.x - p.x, n.actor.pos.z - p.z) - h; if (Math.cos(a) < 0.985) continue; n.cd.aim = api.time + 7; if (n.report.active) { n.report.stop(); n.hold(n.weapon); } if (n.trait.strong && api.rng.chance(0.4)) { n.react('attack', 18, { target: pl.actor }); n.say(api.lines.pick('fight'), 0, { force: true }); } else { n.react('handsup', 4.5); n.say(api.lines.pick(api.rng.chance(0.6) ? 'aimed' : 'threatened'), 0, { force: true }); game.events.emit('crime', { type: 'assault', pos: n.actor.pos, severity: 1, by: pl.actor, victim: n.actor }); } } }
    if (greetT > 0 || sp > 15) return; let best = null, bd = 49; for (const n of list) { if (n.d2 > bd || n.actor.down || n.mode !== 'walk' || n.cd.greet > api.time || n.sayT > 0 || n.ally || n.police && game.wanted?.level || !CALM.has(n.behavior) && !ACTS[n.behavior] || n.mission || n.report.active) continue; if (!api.inView(n.actor.pos)) continue; best = n; bd = n.d2; }
    if (!best) return; const n = best; n.cd.greet = api.time + 55; greetT = api.rng.range(5, 9); if (sp > 9) { n.say(api.lines.pick('driveWreck'), 0); return; } _ctx.hour = game.sky?.hour ?? 10; _ctx.weather = game.sky?.weather; _ctx.wanted = game.wanted?.level || 0; _ctx.vehicle = v?.type || null; _ctx.weapon = pl.weapon; _ctx.costume = game.economy?.wear?.wear || game.economy?.wear?.hat || null; _ctx.rep = game.economy?.rep ?? 0; _ctx.sinceMission = api.time - missionAt; _ctx.villager = n.villager; n.say(api.lines.context(_ctx), 0);
    if (n.behavior === 'wander' || n.behavior === 'routine' && n.pi < n.path.length) { n.faceT = pl.actor; n.busyT = 1.3; } if (n.poseClip !== 'sit') n.character.oneShot?.(api.rng.chance(0.62) ? 'bow' : 'wave', { upper: true });
  }
  const CALM = new Set(['wander', 'follow', 'routine', 'idle', 'stare']), _ctx = {};
  function onDown(e) { const v = e.actor?.owner; if (!(v instanceof NPC)) return; for (const n of list) if (n !== v && !n.actor.down && n.d2 < 900 && n.actor.pos.distanceToSquared(e.actor.pos) < 120 && CALM.has(n.behavior) && api.rng.chance(0.5)) { n.say(api.lines.pick('downOther')); break; } if (v.soul) v.soul.koUntil = api.time + 40; }

  // ---- キヨ
  function kiyoTick(dt) {
    const k = api.kiyo, pl = game.player; if (!k || k.gone || !pl?.actor || k.mission) return; const L = api.data.kiyo?.lines || {}, p = k.actor.pos; if (k.leaving) { if (k.d2 > 900 || (k.d2 > 200 && !api.inView(p)) || k.arrived()) api.despawn(k); return; }
    if (!k.actor.down) k.actor.hp = Math.min(k.actor.maxHp, k.actor.hp + dt * 4); if (k.actor.down || k.mode === 'ragdoll') return; const v = pl.vehicle;
    if (v && !k.vehicle && pl.mode === 'drive') { const d = p.distanceTo(pl.actor.pos); const room = (v.freeSeat?.(1) ?? -1) > 0 || (v.def.bed && !v.bedRider); if (room && d < 5.5 && Math.abs(v.speed) < 9) { const bed = v.def.bed && !v.bedRider && api.rng.chance(0.88); if (bed ? k.rideBed(v) : k.enterVehicle(v, v.freeSeat(1) > 0 ? v.freeSeat(1) : null)) k.say(api.lines.from(L.ride), 0, { force: true }); } else if (d > 48 && unseen(p)) catchUp(k); }
    else if (!v && k.vehicle) k.leaveVehicle(); else if (!v && k.d2 > 42 * 42 && unseen(p)) catchUp(k);
    if (!k.vehicle && k.behavior !== 'attack') { let t = null, bd = 15 * 15; const wl = game.wanted?.level || 0; for (const n of list) { if (n === k || n.actor.down || n.ally || n.mode !== 'walk') continue; const hostile = (n.behavior === 'attack' && (n.target === pl.actor || n.target === k.actor)) || (n.police && wl > 0 && n.d2 < 36 && game.wanted?.resisting); if (!hostile) continue; const d = n.actor.pos.distanceToSquared(p); if (d < bd) { bd = d; t = n.actor; } } const an = game.animals?.hostileNear?.(pl.actor.pos, 12); if (!t && an) t = an; if (t) { k.setBehavior('attack', { target: t }); if (api.rng.chance(0.5)) k.say(api.lines.from(L.fight)); } else if (k.behavior !== 'follow') k.follow(pl.actor, { dist: 2.2 }); }
    if (k.behavior === 'attack' && k.d2 > 26 * 26) k.follow(pl.actor, { dist: 2.2 }); chatT -= dt; if (chatT <= 0) { chatT = api.rng.range(22, 45); const w = game.wanted?.level || 0; k.say(api.lines.from(w > 1 ? L.wanted : k.vehicle && Math.abs(k.vehicle.speed) > 12 ? L.ride : L.idle)); }
  }
  const unseen = (p) => !api.inView(p) || occluded(p.x, p.y, p.z);
  function catchUp(k) { const s = hiddenSpot(game.player.actor.pos, 14, 34, 6); if (s) { k.teleport(s.x, s.z, 0); k.follow(game.player.actor, { dist: 2.2 }); } }

  function update(dt) {
    // 物理が一度も進んでいない間は衝突判定が空を返す。その間に作られた格子は捨て、住民も出さない
    if (warm < 3) { if (++warm === 3) api.grid?.chunks.clear(); return; } api.time += dt; const pl = game.player?.actor, cam = game.camera; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); if (!pl) return; if (pl.pos.distanceToSquared(last) > 1600) { instant = Math.max(instant, 1.2); } last.copy(pl.pos); if (instant > 0) instant -= dt;
    // 格子を少しずつ先に作る
    if ((warmT -= dt) <= 0 && api.grid) { warmT = 0.05; const G = api.grid, cx = Math.floor((pl.pos.x + 512) / 32), cz = Math.floor((pl.pos.z + 512) / 32); out: for (let r = 0; r < 4; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = cx + i, b = cz + j; if (a < 0 || b < 0 || a > 31 || b > 31 || G.chunks.has(a * 4096 + b)) continue; G._build(a, b, a * 4096 + b); break out; } }
    if (queue.length) { const q = queue.shift(); if (!q.n.gone && q.n.goal) { const p = q.n.actor.pos; api.stats.paths++; const r = walkRoute(api.nav, api.grid, p.x, p.z, q.x, q.z, q.n.uid & 1 ? 1 : -1); q.n.wait = false; if (r?.length) { q.n.path = r; q.n.pi = r.length > 1 ? 1 : 0; } else { api.stats.failed++; q.n.path = []; q.n.pi = 0; const f = q.n.onArrive; q.n.onArrive = null; f?.(false); } } }
    for (let i = 0; i < list.length; i++) { const n = list[i]; n.d2 = n.actor.pos.distanceToSquared(pl.pos); if (((game.time.frame + n.uid) & 7) === 0) n.vis = api.inView(n.actor.pos, 1.5); if (n.jackedBy && n.mode === 'walk' && n.cd.jack < api.time) jacked(n); }
    for (let i = list.length - 1; i >= 0; i--) { const n = list[i]; if (n && !n.gone) n.update(dt); }
    const N = souls.length; for (let k = 0; k < (instant > 0 ? N : 1); k++) { soulTick(souls[soulI], instant > 0 ? dt : dt * N); soulI = (soulI + 1) % N; }
    if ((ambT -= dt) <= 0) { ambT = instant > 0 ? 0.03 : 0.45; ambient(); } if ((game.time.frame & 3) === 0) social(dt * 4); if ((game.time.frame % 12) === 5) kiyoTick(0.2);
  }
  function jacked(n) { n.jackedBy = null; if (n.mission) return; n.say(api.lines.pick('carjacked'), 0, { force: true }); const pl = game.player?.actor; if (n.trait.strong || api.rng.chance(n.trait.brave * 0.6)) n.react('attack', 14, { target: pl }); else n.react('flee', 9, { from: pl, slow: api.rng.chance(0.4) }); }
  function frame(al) { for (const n of list) n.frame(al); }
  game.npcs = api; return api;
};
