// 交通。game.traffic。車線追従の車・バス・ゴミ収集車・トラクター・駐車車両。
// 遠距離=レール(物理なし)、35m以内=本物の物理で運転。左側通行。
import { Track, offsetPolyline, smoothPolyline, wrapAngle } from './nav.js';
import { steerTo, railTo, offRail } from './driver.js';
import { heightAt } from '../player/util.js';
import { curve } from './npcs.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const BIG = new Set(['bus', 'garbage', 'bulldozer', 'combine']);

export default (game) => {
  const cars = [], parked = [], P = {}, Q = {}, T = {}; let spawnT = 0, parkT = 0, rng, cfg, nav, edges = [], busTrack = null, busStops = [], t = 0, instant = 0;
  const api = {
    name: 'traffic', order: 160, cars, parked, stats: { spawned: 0, stuck: 0 }, blockades: [],
    init() {
      game.traffic = api; rng = game.rng.stream('traffic'); cfg = game.data.npcs?.traffic || { max: 0, density: [[0, 0]], mix: {}, colors: ['#ffffff'], speed: { default: 7 } }; nav = game.npcs?.nav; if (!nav) return; const half = 470;
      for (const n of nav.nodes) n.rim = Math.abs(n.x) > half || Math.abs(n.z) > half; edges = nav.edges.filter((e) => e.width >= 3.4 && e.surface !== 'gravel' && [e.a, e.b].every((n) => n.edges.length > 1 || n.rim));
      parked.push(...(game.data.world?.parking || []).map((p, i) => ({ ...p, i, v: null, gone: 0 }))); buildBus();
      game.events.on('vehicle:crash', onCrash); game.events.on('player:enterVehicle', ({ v }) => { const c = v.traffic; if (c) drop(c); for (const p of parked) if (p.v === v) { p.v = null; p.gone = t + 240; } });
    },
    reset() { for (const c of cars.slice()) { drop(c); } cars.length = 0; for (const p of parked) { p.v = null; p.gone = 0; } api.blockades.length = 0; spawnT = 0; parkT = 0; t = 0; instant = 2; },
    get cap() { return game.settings.quality === 'low' ? 9 : 16; },
    /** 道路の最寄り点 */ nearest: (x, z) => nav?.nearest(x, z),
    alarm(pos, r, kind) { if (kind !== 'shot' && kind !== 'explosion') return; for (const c of cars) if (!c.fixed && c.v.actor.pos.distanceTo(pos) < r + 15) { c.panic = 9 + rng.next() * 8; if (c.driver) c.driver.say(game.npcs.lines.pick('flee')); } },
    blockade(x, z, r = 9) { const b = { x, z, r }; api.blockades.push(b); return { remove() { const i = api.blockades.indexOf(b); if (i >= 0) api.blockades.splice(i, 1); } }; },
    update, dispose() {},
  };

  // ---- 経路
  const limit = (e) => cfg.speed[e.road] ?? cfg.speed.default; const laneOff = (e) => (w) => (w >= 4.8 ? w / 4 : w * 0.16);
  function nextLeg(node, from, c) { let best = null; const ok = node.edges.filter((e) => e !== from && edges.includes(e) && !(BIG.has(c.type) && e.width < 4)); if (!ok.length) return null; best = rng.pick(ok); if (from && rng.chance(0.55)) { const s = ok.find((e) => e.road === from.road); if (s) best = s; } return { e: best, dir: best.a === node ? 1 : -1 }; }
  const legPts = (l) => { const p = l.e.pts.map((q) => [q[0], q[1], l.e.width]); return l.dir > 0 ? p : p.reverse(); };
  const legEnd = (l) => (l.dir > 0 ? l.e.b : l.e.a);
  function rebuild(c) {
    while (c.legs.length < 3) { const l = c.legs[c.legs.length - 1], n = legEnd(l); if (n.rim) break; const k = nextLeg(n, l.e, c); if (!k) break; c.legs.push(k); }
    const pts = []; c.marks = []; for (const l of c.legs) { for (const q of legPts(l)) { const a = pts[pts.length - 1]; if (!a || (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 > 0.5) pts.push(q); } }
    c.track = new Track(smoothPolyline(offsetPolyline(pts, laneOff()), 6)); let s = 0; for (const l of c.legs) { s += l.e.len; const n = legEnd(l); c.marks.push({ s: c.track.nearest(n.x, n.z), n, l }); }
    void s;
  }
  function buildBus() {
    const W = (e) => e.width >= 4.8, way = [[62, 228], [200, 110], [235, -18], [62, -38], [25, 30], [28, 140], [62, 234]]; const pts = []; for (let i = 0; i + 1 < way.length; i++) for (const p of nav.route(...way[i], ...way[i + 1], W)) { const a = pts[pts.length - 1]; if (!a || (a[0] - p[0]) ** 2 + (a[1] - p[1]) ** 2 > 0.5) pts.push(p); } if (pts.length < 4) return; busTrack = new Track(smoothPolyline(offsetPolyline(pts, (w) => w / 4), 7));
    for (const b of game.data.world?.instances?.busstop || []) { const s = busTrack.nearest(b[0], b[2]); if (busTrack.lastD2 < 64 && !busStops.some((q) => Math.abs(q - s) < 30)) busStops.push(s); } busStops.sort((a, b) => a - b); api.busTrack = busTrack; api.busStops = busStops;
  }

  // ---- 生成
  function add(type, x, z, heading, o = {}) {
    const v = game.vehicles?.spawn?.(type, { x, z, heading, color: o.color ?? (type === 'bus' || type === 'garbage' || type === 'tractor' ? undefined : rng.pick(cfg.colors)) }); if (!v) return null; const c = { v, type, st: {}, s: 0, legs: [], track: null, driver: null, panic: 0, gap: 99, wait: 0, side: 0, sideT: 0, chk: rng.next() * 0.2, phys: false, hold: 0, ...o }; v.traffic = c; cars.push(c); api.stats.spawned++; return c;
  }
  function drop(c, kill = false) { const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); const v = c.v; v.traffic = null; offRail(v); if (kill) { if (c.driver) game.npcs?.despawn(c.driver); game.vehicles.despawn(v); } }
  const room = () => (game.vehicles?.list?.length || 0) < api.cap;
  function clearAt(x, z, r) { for (const v of game.vehicles.list) if ((v.actor.pos.x - x) ** 2 + (v.actor.pos.z - z) ** 2 < r * r) return false; return true; }
  function trySpawn() {
    const p = game.player?.actor?.pos; if (!p || !room()) return; const h = game.sky?.hour ?? 10; let want = Math.min(cfg.max, curve(cfg.density, h)); if (game.settings.quality === 'low') want *= 0.55; if (game.wanted?.level >= 3) want *= 0.4; let fr = 0, bus = null, gar = null, trac = null; for (const c of cars) { if (c.type === 'bus') bus = c; else if (c.type === 'garbage') gar = c; else if (c.type === 'tractor') trac = c; else fr++; }
    const lv = game.wanted?.level || 0;
    if (busTrack && !bus && lv < 5 && h >= cfg.bus.hours[0] && h < cfg.bus.hours[1] && game.data.vehicles?.bus) { for (let i = 0; i < 4; i++) { const s = rng.next() * busTrack.len; busTrack.at(s, P); const d = Math.hypot(P.x - p.x, P.z - p.z); if (d > 320 || !game.npcs.canAppear(P.x, P.z, 60) || !clearAt(P.x, P.z, 14)) continue; add('bus', P.x, P.z, P.heading, { fixed: true, track: busTrack, s, loop: true, vmax: 9.5, stops: busStops, dwell: cfg.bus.dwell, driverId: 'nonomura' }); return; } }
    if (!gar && h >= cfg.garbage.hours[0] && h < cfg.garbage.hours[1] && game.data.vehicles?.garbage && rng.chance(0.3)) { if (spawnLoop('garbage', p, [[25, 0], [-30, 22], [-78, 28], [-126, 50], [-80, 98], [-20, 100], [27, 108], [25, 0]], { vmax: 6, driverId: 'kobayashi', dwell: cfg.garbage.dwell, stopPois: cfg.garbage.stops })) return; }
    if (!trac && h >= cfg.tractor.hours[0] && h < cfg.tractor.hours[1] && game.data.vehicles?.tractor && rng.chance(0.25)) { if (spawnLoop('tractor', p, [[27, 60], [70, 54], [112, 50], [111, -20], [110, -38], [60, -39], [25, -38], [27, 60]], { vmax: 4.0, slow: true })) return; }
    if (fr >= want) return; for (let i = 0; i < 6; i++) {
      const e = rng.pick(edges); if (!e) return; nav.at(e, rng.next() * e.len, P); const d = Math.hypot(P.x - p.x, P.z - p.z); if (d < (instant > 0 ? 25 : 55) || d > 230 || !game.npcs.canAppear(P.x, P.z, 40) || !clearAt(P.x, P.z, 22)) continue;
      let tot = 0; for (const k in cfg.mix) if (game.data.vehicles?.[k]) tot += cfg.mix[k]; let x = rng.next() * tot, type = 'keitora'; for (const k in cfg.mix) { if (!game.data.vehicles?.[k]) continue; if ((x -= cfg.mix[k]) <= 0) { type = k; break; } }
      const dir = rng.chance(0.5) ? 1 : -1, bike = type === 'bicycle' || type === 'scooter', c0 = { type, legs: [{ e, dir }] }; rebuild(c0); const s = c0.track.nearest(P.x, P.z); c0.track.at(s, Q); const c = add(type, Q.x, Q.z, Q.heading, { legs: c0.legs, track: c0.track, marks: c0.marks, s, vmax: type === 'bicycle' ? 4.6 : type === 'scooter' ? 8.5 : 99, bike }); if (c) c.v.speed = 4; return;
    }
  }
  function spawnLoop(type, p, way, o) { const pts = []; for (let i = 0; i + 1 < way.length; i++) for (const q of nav.route(...way[i], ...way[i + 1])) { const a = pts[pts.length - 1]; if (!a || (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 > 0.5) pts.push(q); } if (pts.length < 3) return false; const tr = new Track(smoothPolyline(offsetPolyline(pts, (w) => w * 0.18), 5)); let stops = []; if (o.stopPois) for (const id of o.stopPois) { const k = game.npcs.pois.find((q) => q.id === id); if (!k) continue; const s = tr.nearest(k.x, k.z); if (tr.lastD2 < 400) stops.push(s); } stops.sort((a, b) => a - b);
    for (let i = 0; i < 5; i++) { const s = rng.next() * tr.len; tr.at(s, P); const d = Math.hypot(P.x - p.x, P.z - p.z); if (d > 330 || !game.npcs.canAppear(P.x, P.z, 45) || !clearAt(P.x, P.z, 14)) continue; return !!add(type, P.x, P.z, P.heading, { fixed: true, track: tr, s, loop: true, stops, ...o }); } return false; }

  // ---- 駐車
  function parking() {
    const p = game.player?.actor?.pos; if (!p) return; let n = 0; const R = game.settings.quality === 'low' ? 55 : 85, maxP = game.settings.quality === 'low' ? 4 : 7; for (const k of parked) { if (!k.v) continue; if (k.v.dead) { k.v = null; continue; } const d = Math.hypot(k.x - p.x, k.z - p.z), a = k.v.actor.pos; if (Math.hypot(a.x - p.x, a.z - p.z) > R + 25 && !k.v.driver && !k.v.persistent && d > R + 25) { game.vehicles.despawn(k.v); k.v = null; } else if (!k.keep) n++; }
    const c = []; for (const k of parked) { if (k.v || k.gone > t) continue; const keep = k.owner === 'ume_house', d = Math.hypot(k.x - p.x, k.z - p.z); if (!keep && (d > R || n >= maxP || !room())) continue; if (!keep && !game.npcs.canAppear(k.x, k.z, instant > 0 ? 0 : 12)) continue; c.push({ k, d, keep }); } c.sort((a, b) => (b.keep - a.keep) || a.d - b.d); const q = c[0]; if (!q) return; const { k, keep } = q; if (!clearAt(k.x, k.z, 1.6)) { k.gone = t + 20; return; }
    const types = k.types.filter((x) => game.data.vehicles?.[x]); if (!types.length) { k.gone = 1e9; return; } const v = game.vehicles?.spawn?.(types[k.i % types.length], { x: k.x, z: k.z, heading: k.heading, persistent: keep, locked: !keep && k.owner !== 'kiyo_house' && (k.i * 7) % 5 === 0 }); if (!v) { k.gone = 1e9; return; } k.v = v; k.keep = keep; if (keep) v.playerOwned = true; if (k.owner === 'kiyo_house') v.free = true; v.parked = k;
  }

  // ---- 運転
  function check(c, dt) {   // 前方の間隔
    const v = c.v, p = v.actor.pos, h = v.heading, s = Math.sin(h), z = Math.cos(h), hw = v.def.dims[0] / 2 + 0.35, hl = v.def.dims[2] / 2; let gap = 99, who = null; const D = 6 + Math.abs(v.speed) * 1.9;
    const test = (x, y, L, W, o, kind) => { const dx = x - p.x, dz = y - p.z, al = dx * s + dz * z - hl - L, la = dx * z - dz * s; if (al < -hl || al > D || Math.abs(la - c.side * 0.7) > hw + W) return; if (al < gap) { gap = al; who = o; c.whoKind = kind; } };
    for (const o of game.vehicles.list) { if (o === v) continue; const dh = Math.abs(Math.sin(wrapAngle(o.heading - h))); const L = o.def.dims[2] / 2 * (1 - dh) + o.def.dims[0] / 2 * dh, W = o.def.dims[0] / 2 * (1 - dh) + o.def.dims[2] / 2 * dh; test(o.actor.pos.x, o.actor.pos.z, L, W * 0.9, o, 'car'); }
    for (const n of game.npcs.list) if (!n.vehicle && !n.actor.down) test(n.actor.pos.x, n.actor.pos.z, 0.3, 0.35, n, 'man'); else if (n.actor.down) test(n.actor.pos.x, n.actor.pos.z, 0.6, 0.6, n, 'man'); const pl = game.player; if (pl?.actor && !pl.vehicle) test(pl.actor.pos.x, pl.actor.pos.z, 0.3, 0.45, pl, 'player'); for (const b of api.blockades) test(b.x, b.z, b.r * 0.5, 3, b, 'block'); c.gap = gap; c.who = who;
    // 交差点: 非優先側は譲る
    c.yield = 0; if (c.marks && !c.panic) for (const m of c.marks) { const d = m.s - c.s; if (d < 2 || d > 16 || m.n.edges.length < 3) continue; const main = m.l.e.width >= Math.max(...m.n.edges.map((e) => e.width)) - 0.1; if (main) continue; c.yield = 1; for (const o of cars) { if (o === c || o.yield) continue; const q = o.v.actor.pos, dn = Math.hypot(q.x - m.n.x, q.z - m.n.z); if (dn < 18 && o.v.speed > 2) { c.yield = 2; break; } } if (c.yieldT > 5) c.yield = 1; break; } c.yieldT = c.yield === 2 ? (c.yieldT || 0) + dt : 0;
  }
  function drive(c, dt, d2) {
    const v = c.v, p = v.actor.pos, near = d2 < (c.phys ? 50 * 50 : 36 * 36); if (c.hold > 0) { c.hold -= dt; }
    if ((c.chk -= dt) <= 0) { c.chk = near ? 0.12 : 0.3; check(c, c.chk + dt); }
    // 進み
    const s0 = c.s; c.s += Math.max(0, v.speed) * dt; if (((game.time.frame + (c.v.id.length ? c.v.id.charCodeAt(1) : 0)) & 7) === 0) { c.track.at(c.s, T); const e = (T.x - p.x) * Math.sin(T.heading) + (T.z - p.z) * Math.cos(T.heading); if (Math.hypot(T.x - p.x, T.z - p.z) < 14) c.s -= clamp(e, -2, 2); else { const n = c.track.nearest(p.x, p.z); if (c.track.lastD2 < 400) c.s = n; } } if (c.s < 0) c.s = 0;
    if (c.s >= c.track.len - 1) { if (c.loop) c.s = 0; else if (c.legs.length <= 1 || legEnd(c.legs[c.legs.length - 1]).rim) { c.done = true; return; } }
    if (!c.loop && c.marks && c.marks.length > 1 && c.s > c.marks[0].s + 14) { c.legs.shift(); rebuild(c); c.s = c.track.nearest(p.x, p.z); }
    // 目標速度
    const vN = Math.abs(v.speed), edge = c.legs[0]?.e; let want = Math.min(c.vmax ?? 99, c.loop ? c.vmax : limit(edge)); c.track.at(c.s + 4 + vN * 0.7, Q); c.track.at(c.s + 9 + vN * 1.5, P); const bend = Math.abs(wrapAngle(P.heading - v.heading)); want *= clamp(1.15 - bend * 0.85, 0.32, 1); if (game.sky?.weather === 'rain') want *= 0.88; if (c.yield === 2) want = 0; else if (c.yield === 1) want = Math.min(want, 3.5);
    if (c.panic > 0) { c.panic -= dt; want = Math.min(want * 1.7, 19); }
    if (c.stops?.length && !(c.panic > 0)) { let g = 1e9, k = -1; for (let i = 0; i < c.stops.length; i++) { const d = (c.stops[i] - c.s + c.track.len) % c.track.len; if (d < g) { g = d; k = i; } } if (g < 26 && c.lastStop !== k) { want = Math.min(want, Math.max(0, (g - 1.2) * 0.55)); if (g < 1.8) { c.hold = c.dwell || 6; c.lastStop = k; game.audio?.play?.(c.type === 'bus' ? 'door_open' : 'garbage', { pos: p }); } } else if (g > 40 && c.lastStop === k) c.lastStop = -1; }
    if (c.hold > 0) want = 0;
    // 障害物
    const G = c.gap - 1.6; if (c.who) { const os = c.whoKind === 'car' ? Math.max(0, c.who.speed * Math.cos(wrapAngle(c.who.heading - v.heading))) : 0; if (c.panic > 0 && c.whoKind !== 'car') want = Math.min(want, Math.max(3, G)); else want = Math.min(want, os + Math.max(0, G) * 0.75); if (G < 0.4 && os < 0.5) want = 0; }
    if (want < 0.4 && c.who && !(c.hold > 0) && c.yield !== 2) { c.wait += dt; const pl = c.whoKind === 'player' || c.who === game.player?.vehicle; if (c.wait > 1.2 && c.honk !== 1 && (pl || rng.chance(0.004))) { c.honk = 1; v.horn(true); c.honkT = 0.35 + rng.next() * 0.5; if (pl && c.driver && c.wait < 4) c.driver.say(game.npcs.lines.pick(c.type === 'tractor' ? 'tractor' : 'driverHonk')); } if (c.wait > 4.2) { c.side = c.whoKind === 'block' ? 0 : -2.4; c.sideT = 5; if (c.whoKind === 'block' && !c.loop) { uturn(c); } } if (c.wait > 11 && c.panic > 0 && c.driver) bail(c); if (c.wait > 25 && !game.npcs.inView(p, 3)) c.done = true; } else if (want > 1) c.wait = Math.max(0, c.wait - dt * 2);
    if (c.sideT > 0) { c.sideT -= dt; want = Math.max(want, c.gap > 0.5 || Math.abs(c.side) > 1.8 ? 2.6 : 0); if (c.sideT <= 0) c.side = 0; }
    if (c.honkT > 0 && (c.honkT -= dt) <= 0) { v.horn(false); c.honkT = 0; c.honkCd = 3; } if (c.honkCd > 0 && (c.honkCd -= dt) <= 0) c.honk = 0;
    c.lat = (c.lat || 0) + (c.side - (c.lat || 0)) * (1 - Math.exp(-1.6 * dt)); const tx = Q.x + Math.cos(Q.heading) * c.lat, tz = Q.z - Math.sin(Q.heading) * c.lat;
    if (near && !c.phys) { c.phys = true; offRail(v); } else if (!near && c.phys) { c.phys = false; }
    if (c.phys) { steerTo(v, tx, tz, want, c.st, dt, { reverse: want > 1 && !c.who }); if (!v.upright) { c.flip = (c.flip || 0) + dt; if (c.flip > 2) { if (c.driver) bail(c); else c.done = true; } } } else railTo(v, c.st, tx, tz, want);
    void s0;
  }
  function uturn(c) { const l = c.legs[0]; if (!l) return; c.legs = [{ e: l.e, dir: -l.dir }]; rebuild(c); c.s = c.track.nearest(c.v.actor.pos.x, c.v.actor.pos.z); c.wait = 0; c.who = null; c.gap = 99; }
  /** 運転手が車を捨てて逃げる */
  function bail(c, mad = false) { const n = c.driver, v = c.v; drop(c); v.horn(false); if (!n || n.gone) return; if (n.vehicle) n.leaveVehicle(); n.persistent = false; n.ambient = true; n.base = { b: 'wander', o: {} }; const pl = game.player?.actor; if (mad) n.react('attack', 16, { target: pl }); else n.react('flee', 10, { from: pl }); }
  api.bail = bail;
  function driver(c, d2) {
    if (c.driver) { if (c.driver.gone) c.driver = null; else if (c.driver.vehicle !== c.v) { const n = c.driver; n.ambient = true; n.persistent = false; if (n.behavior === 'script') { n.base = { b: 'wander', o: {} }; if (n.mode === 'walk') n.setBehavior('wander'); else n.behavior = 'wander'; } drop(c); return; } else if (d2 > 60 * 60) { game.npcs.despawn(c.driver); c.driver = null; } return; }
    if (d2 > 48 * 48 || game.npcs.list.length >= game.npcs.cap) return; const V = c.driverId && game.data.npcs.villagers.find((v) => v.id === c.driverId), busy = V && game.npcs.list.some((n) => n.villager === V); const arch = V ? V.archetype : c.type === 'tractor' ? 'jiji' : rng.pick(game.data.npcs.drivers.archetypes); const N = game.data.npcs.names; const n = game.npcs.spawn(arch, { x: c.v.actor.pos.x, z: c.v.actor.pos.z, heading: c.v.heading, name: V && !busy ? V.name : rng.pick(N.sei), seed: V ? V.seed : 200 + rng.int(0, 5), villagerData: busy ? null : V, behavior: 'script', persistent: true, vehicle: c.v, trait: V ? undefined : { brave: rng.next() * 0.8, phone: 0.3 + rng.next() * 0.7, nosy: 0.5, strong: rng.chance(0.12) ? 1 : 0, power: 1.4 } }); if (!n) return; if (n.vehicle !== c.v) { game.npcs.despawn(n); return; } n.isDriver = true; c.driver = n;
  }
  function onCrash({ v, other, dv }) {
    const pv = game.player?.vehicle; for (const x of [v, other]) { const c = x?.traffic; if (!c) continue; const by = v === pv || other === pv; if (!by) { c.hold = Math.max(c.hold, 1.5); continue; } c.hold = 2.2; const n = c.driver; if (!n || c.fixed && dv < 7) { n?.say(game.npcs.lines.pick('driverHit')); continue; } n.say(game.npcs.lines.pick('driverHit'), 0, { force: true }); const k = rng.next(); if (dv > 7 || k < 0.35 + n.trait.brave * 0.4) c.exitT = { t: 0.9, mad: n.trait.brave > 0.55 || !!n.trait.strong }; else c.panic = 10; }
  }

  function update(dt) {
    if (!nav || !game.vehicles?.spawn) return; t += dt; if (instant > 0) instant -= dt; const p = game.player?.actor?.pos; if (!p) return;
    if ((spawnT -= dt) <= 0) { spawnT = instant > 0 ? 0.08 : 0.7; trySpawn(); } if ((parkT -= dt) <= 0) { parkT = instant > 0 ? 0.03 : 0.4; parking(); }
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i], v = c.v; if (!c || v.dead) { cars.splice(i, 1); continue; } const d2 = v.actor.pos.distanceToSquared(p); if (v.driver?.kind === 'player' || v.wreck || v.burning) { drop(c); continue; }
      if (((game.time.frame + i) % 15) === 0) { driver(c, d2); if (v.traffic !== c) continue; } if (c.exitT) { c.exitT.t -= dt; if (c.exitT.t <= 0) { bail(c, c.exitT.mad); continue; } }
      if (c.done || (d2 > (c.fixed ? 420 * 420 : 250 * 250)) || (d2 > 130 * 130 && !c.fixed && rng.chance(0.0006))) { if (!game.npcs.inView(v.actor.pos, 3) || d2 > 200 * 200) { drop(c, true); continue; } if (c.done) { steerTo(v, 0, 0, 0, c.st, dt); continue; } }
      if (v.flooded || v.fallen || v.broken) { if (c.driver) bail(c); else drop(c); continue; }
      drive(c, dt, d2);
    }
  }
  void heightAt; game.traffic = api; return api;
};
