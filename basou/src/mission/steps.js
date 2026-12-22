// 手順(step)の実装。HANDLERS[type] = {enter(r,s,st), update(r,s,st,dt)→true で完了, exit(r,s,st), instant}
// r = Runner（missions.js）、s = JSONの手順、st = 手順ごとの一時状態。DSLの説明は docs/MISSION_DSL.md
import { hyp, isDown, yenText, clamp } from './util.js';

const P = (r) => r.ppos();
const near = (r, q, rad) => { const p = P(r); return !!p && !!q && hyp(p.x, p.z, q.x, q.z) <= rad; };
const inVehicle = (r, tag) => { const v = r.game.player?.vehicle; if (!v) return false; if (!tag) return true; const e = r.ent(tag); return e ? e.obj === v : true; };
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);

/** 指定された乗り物に乗っているか。乗っていなければ車へ案内する。乗り物機能が無い環境では徒歩で通す */
function needVehicle(r, s, st) {
  if (!s.vehicle) return true; const e = r.ent(s.vehicle);
  if (!e) return !r.game.vehicles?.spawn || true;
  if (e.phantom || inVehicle(r, s.vehicle)) { if (st.getIn) { st.getIn = false; r.objective(s.text); r.game.ui?.help?.('', 0); } return true; }
  if (!st.getIn) { st.getIn = true; r.objective(s.getIn || `[[${e.name || '乗り物'}]]に乗れ`); }
  r.mark('go', e.actor?.pos, { color: '#5bc0ff', icon: 'car', label: e.name }); return false;
}

function pointSet(r, s, st, list, use) {   // 複数地点を任意順で処理する共通部
  st.points = list.map((t, i) => {
    const q = t.ent ? null : r.pos(t.at || t), id = `ms_${r.def.id}_${r.i}_${i}`, e = t.ent ? r.ent(t.ent, t.i || 0) : null, pt = { t, i, q, e, done: false, id };
    pt.where = () => pt.q || e?.actor?.pos || e?.obj?.object?.position || null;
    pt.h = r.game.interact?.register({ id, getPos: pt.where, radius: t.r || s.r || 2.4, priority: 5, hold: t.hold ?? s.hold ?? 0, label: t.label || s.label || '調べる', holdLabel: t.holdLabel || s.holdLabel, vehicle: t.vehicle || s.fromVehicle ? 'any' : undefined, enabled: () => !pt.done && !r.busy && (!s.order || i === st.points.findIndex((x) => !x.done)), onUse: () => use(pt) });
    if (t.name) r.mark(id, pt.where(), { label: t.name, icon: t.icon || 'dot' }); return pt;
  });
}
function finishPoint(r, s, st, pt) {
  pt.done = true; pt.h?.remove?.(); r.mark(pt.id, null); r.count(st.points.filter((x) => x.done).length, s.need || st.points.length); r.game.audio?.play?.('confirm');
}
function clearPoints(r, st) { for (const p of st.points || []) { p.h?.remove?.(); r.mark(p.id, null); } }
function markPoints(r, st, icon) { let best = null, bd = 1e9; const p = P(r); for (const x of st.points) { if (x.done) continue; const q = x.where(); if (!q) continue; r.mark(x.id, q, { icon: x.t.icon || icon || 'dot', label: x.t.name || '' }); const d = p ? hyp(p.x, p.z, q.x, q.z) : 0; if (d < bd) { bd = d; best = q; } } r.guide(best); return best; }

export const HANDLERS = {
  // ---- 即時
  spawn: { instant: true, enter(r, s) { for (const e of arr(s.ents)) r.spawn(e); if (s.tag) r.spawn(s); } },
  despawn: { instant: true, enter(r, s) { for (const t of arr(s.tag)) r.despawn(t); } },
  set: { instant: true, enter(r, s) {
    const g = r.game; if (s.hour != null) g.sky?.setHour?.(s.hour); if (s.weather) g.sky?.setWeather?.(s.weather, s.fade ?? 4); if (s.wanted != null) { if (s.wanted) g.wanted?.set?.(s.wanted); else g.wanted?.clear?.(); }
    if (s.flag) r.flags[s.flag] = s.value ?? true; if (s.music !== undefined) g.audio?.music?.(s.music); if (s.rep) g.economy?.addRep?.(s.rep, r.def.title);
    if (s.hp) g.economy?.heal?.(999, 100);
    for (const b of arr(s.behavior)) for (const e of r.all(b.tag)) r.behave(e, b.do, b);
  } },
  give: { instant: true, enter(r, s) { const g = r.game; if (s.weapon) { g.player?.giveWeapon?.(s.weapon, s.ammo ?? Infinity); if (g.economy?.flags) g.economy.flags['w_' + s.weapon] = true; } if (s.item && !(r.replaying && g.economy?.hasItem?.(s.item))) g.economy?.addItem?.(s.item, s.n || 1); if (s.yen && !r.replaying) g.economy?.add?.(s.yen, 'mission'); if (s.toast) g.ui?.toast?.(s.toast, s.icon || 'item'); } },
  take: { instant: true, enter(r, s) { r.game.economy?.addItem?.(s.item, -(s.n || 1)); } },
  timer: { instant: true, enter(r, s) { if (s.stop) r.timer = null; else r.timer = { left: s.sec, label: s.label || '', reason: s.reason || '時間切れ' }; if (!r.timer) r.game.ui?.timer?.(null); } },
  place: { instant: true, enter(r, s) { r.place(s.at); } },
  // ---- 演出
  cutscene: { enter(r, s, st) { if (s.place) r.place(s.place); r.ensureCast(s.lines); r.play(s.lines || s.shots || [], () => { st.end = true; }); }, update: (r, s, st) => st.end || !r.cut.active },
  say: { enter(r, s) { r.say(s.lines || [{ who: s.who, text: s.line || s.say }]); }, update: () => true },
  wait: { update: (r, s, st) => st.t >= (s.sec || 1) },
  /** 操作の手ほどき。やれば進む。やらなくても max 秒で進む（詰まらせない） */
  learn: {
    enter(r, s, st) { st.sum = 0; st.hT = 6; if (s.action === 'phone') st.off = r.game.events.on('phone:call', () => { st.ok = true; }); },
    update(r, s, st, dt) {
      const g = r.game, p = P(r); if (g.state !== 'play') return false;
      if (s.action === 'look') { const e = g.camera.matrixWorld.elements, a = Math.atan2(e[8], e[10]); if (st.a != null) { let d = Math.abs(a - st.a); if (d > Math.PI) d = Math.PI * 2 - d; st.sum += d; } st.a = a; if (st.sum > 0.7) st.ok = true; }
      else if (s.action === 'walk') { if (st.x != null) st.sum += Math.min(0.5, hyp(p.x, p.z, st.x, st.z)); st.x = p.x; st.z = p.z; if (st.sum > 4) st.ok = true; }
      if ((st.hT -= dt) < 0 && !st.ok) { st.hT = 6; r.game.ui?.help?.(r.helpText(s), 6.2); }
      return (st.ok && st.t > 1.2) || st.t > (s.max || 20);
    },
    exit(r, s, st) { st.off?.(); r.game.ui?.help?.('', 0); if (st.ok) r.game.audio?.play?.('confirm'); },
  },
  choice: {
    enter(r, s, st) {
      st.pick = null; const opts = s.options, c = r.game.ui?.choice; r.busy = true;
      if (!c || r.auto) { st.pick = s.default || 0; return; }
      const tok = r.token; Promise.resolve(c.call(r.game.ui, s.title, opts.map((o) => ({ label: o.label, sub: o.sub, cost: o.cost, enabled: !o.cost || r.game.economy.yen >= o.cost })))).then((i) => { if (r.token === tok) st.pick = i >= 0 ? i : s.default || 0; }, () => { st.pick = s.default || 0; });
    },
    update(r, s, st) { if (st.pick == null) return false; const o = s.options[st.pick] || s.options[0]; if (o.flag) r.flags[o.flag] = o.value ?? true; if (o.cost) r.game.economy?.spend?.(o.cost, 'mission'); if (o.say) r.say(o.say); if (o.goto) r.jump = o.goto; return true; },
    exit(r) { r.busy = false; },
  },
  // ---- 移動
  goto: {
    enter(r, s, st) { st.q = r.pos(s.at); st.r = s.r || 4; },
    update(r, s, st) {
      if (s.at?.ent) st.q = r.pos(s.at) || st.q; if (s.vehicle && !needVehicle(r, s, st)) { r.guide(null); return false; }
      r.mark('go', st.q, { icon: s.icon || 'goal', label: s.label || '' }); r.guide(st.q);
      return near(r, st.q, st.r) && (!s.onFoot || !r.game.player?.vehicle);
    },
    exit(r) { r.mark('go', null); r.guide(null); },
  },
  drive: {
    enter(r, s, st) {
      st.q = s.at ? r.pos(s.at) : null; st.r = s.r || 7; if (s.cargo) { st.cargo = r.cargo ??= { n: s.cargo.n, name: s.cargo.name || '荷' }; st.off = r.game.events.on('vehicle:crash', (e) => { const v = r.ent(s.vehicle)?.obj; if (!v || e.v !== v || r.t0 - (st.last || -9) < 0.8) return; st.last = r.t0; const l = Math.min(r.cargo.n, clamp(Math.round((e.impulse || 1) / (s.cargo.k || 2500)), 1, 5)); r.cargo.n -= l; r.game.ui?.toast?.(`${r.cargo.name}が${l}${s.cargo.unit || '本'}落ちた`, 'warn'); r.game.fx?.burst?.('leaf', v.actor.pos, {}); r.count(r.cargo.n, s.cargo.n); }); r.count(r.cargo.n, s.cargo.n); }
    },
    update(r, s, st) {
      if (st.cargo && r.cargo.n < (s.cargo.min || 1)) { r.fail(s.cargo.fail || `${r.cargo.name}がなくなった`); return false; }
      if (!needVehicle(r, s, st)) { r.guide(null); return false; } if (!st.q) return true;
      r.mark('go', st.q, { icon: 'goal', label: s.label || '' }); r.guide(st.q); const v = r.game.player?.vehicle;
      return near(r, st.q, st.r) && (!s.stop || !v || Math.abs(v.speed || 0) < 2.5);
    },
    exit(r, s, st) { st.off?.(); r.mark('go', null); r.guide(null); r.count(null); },
  },
  race: {   // checkpoints を順に通る。rivals が先に全部通ると負け
    enter(r, s, st) { st.k = 0; st.lap = 0; st.pts = s.checkpoints.map((c) => r.pos(c)); st.laps = s.laps || 1; st.rk = {}; st.go = s.countdown ? 3.2 : 0; st.time = 0; },
    update(r, s, st, dt) {
      const g = r.game; if (st.go > 0) {
        for (const t of arr(s.rivals)) for (const e of r.all(t)) if (e.auto) e.auto.paused = st.go; if (!needVehicle(r, s, st)) { r.guide(null); return false; } if (!st.held) { st.held = true; g.player?.setControl?.(false); }   // 乗ってから数え始める
        const a = Math.ceil(st.go - 0.2); st.go -= dt; const b = Math.ceil(st.go - 0.2); if (a !== b && b >= 0) { g.ui?.bigText?.(b > 0 ? String(b) : '発進!'); g.audio?.play?.(b > 0 ? 'count' : 'start'); } if (st.go <= 0) g.player?.setControl?.(true); return false; }
      st.time += dt; g.ui?.timer?.(s.limit ? Math.max(0, s.limit - st.time) : st.time); if (!needVehicle(r, s, st)) { r.guide(null); return false; }
      if (s.limit && st.time > s.limit) { r.fail(s.limitText || '時間切れ'); return false; }
      const q = st.pts[st.k], n = st.pts[(st.k + 1) % st.pts.length]; r.mark('go', q, { icon: 'flag', label: `${st.lap * st.pts.length + st.k + 1}/${st.laps * st.pts.length}`, color: '#ffd23e' }); if (st.pts.length > 1) r.mark('next', st.k + 1 < st.pts.length || st.lap + 1 < st.laps ? n : null, { icon: 'dot', color: '#ffffff' }); r.guide(q);
      for (const t of arr(s.rivals)) for (const e of r.all(t)) { if (!e.actor) continue; const k = (st.rk[e.id] ??= 0), rq = st.pts[k % st.pts.length]; if (rq && hyp(e.actor.pos.x, e.actor.pos.z, rq.x, rq.z) < (s.r || 9) + 3) { st.rk[e.id]++; if (st.rk[e.id] >= st.pts.length * st.laps) { r.fail(s.loseText || `${e.name || '相手'}に先を越された`); return false; } } }
      if (near(r, q, s.r || 9)) { st.k++; g.audio?.play?.('checkpoint'); if (st.k >= st.pts.length) { st.k = 0; st.lap++; } if (st.lap >= st.laps) { r.result.time = st.time; return true; } }
      if (s.rivals) { let mine = st.lap * st.pts.length + st.k, pos = 1; for (const k in st.rk) if (st.rk[k] > mine) pos++; r.count(pos, null, '位'); }
      return false;
    },
    exit(r) { r.mark('go', null); r.mark('next', null); r.guide(null); r.game.ui?.timer?.(null); r.count(null); r.game.player?.setControl?.(true); },
  },
  // ---- 会う・配る・拾う
  talk: {
    enter(r, s, st) {
      const e = s.ent ? r.ent(s.ent) : null; st.pt = () => e?.actor?.pos || st.q; st.q = r.pos(s.at || (s.ent ? { ent: s.ent } : 'player'));
      st.h = r.game.interact?.register({ id: `talk_${r.def.id}_${r.i}`, getPos: st.pt, radius: s.r || 3, priority: 6, label: s.label || `${s.who || e?.name || '相手'}と話す`, enabled: () => !r.cut.active && !st.on, onUse: () => { st.on = true; e?.obj?.face?.(r.game.player?.actor); r.play(s.lines || [], () => { st.end = true; }); } });
    },
    update(r, s, st) { if (st.on) { r.mark('go', null); return st.end || !r.cut.active; } if (r.game.player?.vehicle && near(r, st.pt(), 6)) r.once('getoff', () => r.game.ui?.help?.('降りて話そう（Fキー／乗降ボタン）', 4)); r.mark('go', st.pt(), { icon: 'talk', label: s.who || '' }); r.guide(st.pt()); return false; },
    exit(r, s, st) { st.h?.remove?.(); r.mark('go', null); r.guide(null); },
  },
  deliver: {
    enter(r, s, st) {
      pointSet(r, s, st, s.targets, (pt) => { finishPoint(r, s, st, pt); if (s.item) r.game.economy?.addItem?.(s.item, -1); r.game.player?.character?.oneShot?.('bow', { upper: false }); if (pt.t.lines) r.say(pt.t.lines); if (pt.t.spawn) for (const e of arr(pt.t.spawn)) r.spawn(e); r.game.economy && r.game.economy.stats.deliveries++; });
      r.count(0, s.need || st.points.length);
    },
    update(r, s, st) { markPoints(r, st, s.icon || 'mail'); return st.points.filter((p) => p.done).length >= (s.need || st.points.length); },
    exit(r, s, st) { clearPoints(r, st); r.guide(null); r.count(null); },
  },
  interact: {
    enter(r, s, st) {
      pointSet(r, s, st, s.points, (pt) => { finishPoint(r, s, st, pt); const q = pt.where(); if (pt.t.fx || s.fx) r.game.fx?.burst?.(pt.t.fx || s.fx, q, {}); if (pt.t.sfx || s.sfx) r.game.audio?.play?.(pt.t.sfx || s.sfx, { pos: q }); if (pt.t.explode) r.game.combat?.explode?.({ x: q.x, y: q.y + 0.5, z: q.z }, 4, 30, 12, r.game.player?.actor); if (pt.t.breakEnt) r.breakEnt(pt.t.breakEnt, pt.t.bi || 0); if (pt.t.give) r.game.economy?.addItem?.(pt.t.give, 1); if (pt.t.lines) r.say(pt.t.lines); if (pt.t.crime) r.game.events.emit('crime', { type: 'property', pos: q, severity: pt.t.crime, by: r.game.player?.actor }); });
      r.count(0, st.points.length);
    },
    update(r, s, st) { markPoints(r, st, s.icon || 'dot'); return st.points.filter((p) => p.done).length >= (s.need || st.points.length); },
    exit(r, s, st) { clearPoints(r, st); r.guide(null); r.count(null); },
  },
  collect: {
    enter(r, s, st) {
      st.items = s.items.map((it, i) => { const q = r.pos(it.at || it), m = it.model || s.model; return { q, it, i, got: false, prop: m ? r.prop(m, q, it.scale || s.scale) : null, id: `col_${r.i}_${i}` }; }); r.count(0, s.need || st.items.length);
    },
    update(r, s, st) {
      let best = null, bd = 1e9; const p = P(r), R = s.r || 1.7;
      for (const c of st.items) { if (c.got) continue; const d = p ? hyp(p.x, p.z, c.q.x, c.q.z) : 1e9; if (d < R + (r.game.player?.vehicle ? 1.2 : 0)) { c.got = true; c.prop?.remove?.(); r.mark(c.id, null); r.count(st.items.filter((x) => x.got).length, s.need || st.items.length); r.game.audio?.play?.('pickup'); r.game.fx?.burst?.('star', c.q, { scale: 0.4 }); if (!r.game.player?.vehicle) r.game.player?.character?.oneShot?.('pickup', {}); if (s.give) r.game.economy?.addItem?.(s.give, 1); if (c.it.lines) r.say(c.it.lines); continue; } r.mark(c.id, c.q, { icon: s.icon || 'item', label: s.name || '' }); if (d < bd) { bd = d; best = c.q; } }
      r.guide(best); return st.items.filter((x) => x.got).length >= (s.need || st.items.length);
    },
    exit(r, s, st) { for (const c of st.items) { c.prop?.remove?.(); r.mark(c.id, null); } r.guide(null); r.count(null); },
  },
  steal: {   // 金目の物を need 円分以上持ち出し、exit へ。limit 秒で持ち主が戻る
    enter(r, s, st) {
      st.val = 0; st.n = 0; pointSet(r, { ...s, label: null }, st, s.loot.map((l) => ({ hold: 0.45, r: 1.9, ...l, label: `${r.game.economy?.itemDef?.(l.item)?.name || '金目の物'}を拝借する`, holdLabel: '拝借中' })), (pt) => { finishPoint(r, s, st, pt); st.n++; pt.prop?.remove?.(); const v = r.game.economy?.itemDef?.(pt.t.item)?.sell || 1000; st.val += v; r.game.economy?.addItem?.(pt.t.item, 1); r.result.stolen = st.val; r.game.ui?.toast?.(`${r.game.economy?.itemDef?.(pt.t.item)?.name || '品'}（${yenText(v)}相当）`, 'loot'); r.game.player?.character?.oneShot?.('pickup', {}); r.count(st.val, s.need, '円'); });
      for (const pt of st.points) if (pt.t.model) pt.prop = r.prop(pt.t.model, pt.q, pt.t.scale); st.exit = s.exit ? r.pos(s.exit) : null; r.count(0, s.need, '円');
    },
    update(r, s, st, dt) {
      if (s.limit) { r.game.ui?.timer?.(Math.max(0, s.limit - st.t)); if (st.t >= s.limit) { if (st.val >= s.need) { r.flags.caught = true; return true; } r.fail(s.limitText || '持ち主が戻ってきた'); return false; } }
      if (st.val >= s.need) { if (!st.ok) { st.ok = true; r.objective(s.exitText || '欲ばらずに[[外へ出ろ]]'); } if (st.exit) { r.mark('go', st.exit, { icon: 'goal', label: '出口' }); return near(r, st.exit, s.exitR || 4); } return true; }
      if (st.points.every((p) => p.done)) return true; markPoints(r, st, 'loot'); return false;
    },
    exit(r, s, st) { clearPoints(r, st); for (const p of st.points) p.prop?.remove?.(); r.mark('go', null); r.game.ui?.timer?.(null); r.count(null); r.guide(null); },
  },
  // ---- 追う・倒す・壊す・守る
  chase: {   // mode: 'down'=止める/倒す, 'near'=sec秒はりつく, 'toss'=近くで E を n 回
    enter(r, s, st) {
      st.mode = s.mode || 'down'; st.n = 0; st.near = 0; st.far = 0; const e = r.ent(s.ent);
      if (st.mode === 'toss') st.h = r.game.interact?.register({ id: `toss_${r.def.id}_${r.i}`, getPos: () => e?.actor?.pos, radius: s.r || 8, priority: 8, vehicle: 'any', label: s.label || '投げ込む', enabled: () => (st.cool || 0) <= 0, onUse: () => { st.n++; st.cool = s.cool ?? 1.2; r.count(st.n, s.n); r.game.audio?.play?.('throw'); r.game.fx?.burst?.(s.fx || 'dust', e.actor.pos, {}); r.game.player?.character?.oneShot?.('throw', { upper: true }); r.say(arr(s.tossLines?.[st.n - 1])); } });
      if (st.mode === 'toss') r.count(0, s.n);
    },
    update(r, s, st, dt) {
      const e = r.ent(s.ent); if (!e?.actor) return true; const q = e.actor.pos, p = P(r); st.cool = (st.cool || 0) - dt; if (!p) return false;
      const d = hyp(p.x, p.z, q.x, q.z); r.mark('go', q, { icon: 'target', color: '#ff5a2e', label: e.name || '' }); r.guide(d > 30 ? q : null);
      if (d > (s.lost || 170)) { st.far += dt; if (st.far > 1) r.game.ui?.help?.(`離されている　あと${Math.ceil((s.lostSec || 14) - st.far)}秒`, 1.2); if (st.far > (s.lostSec || 14)) { r.fail(s.lostText || `${e.name || '相手'}を見失った`); return false; } } else st.far = 0;
      if (st.mode === 'toss') return st.n >= s.n;
      if (st.mode === 'near') { if (d < (s.r || 9)) st.near += dt; else st.near = Math.max(0, st.near - dt * 0.4); r.game.ui?.progressBar?.('chase', s.label || '追跡', clamp(st.near / s.sec, 0, 1)); return st.near >= s.sec; }
      return e.beaten || isDown(e) || (e.kind === 'vehicle' && (e.obj.hp <= 0 || e.obj.destroyed));
    },
    exit(r, s, st) { st.h?.remove?.(); r.mark('go', null); r.guide(null); r.game.ui?.progressBar?.('chase', '', null); r.count(null); },
  },
  defeat: {
    enter(r, s, st) { st.total = arr(s.ent).reduce((n, t) => n + r.all(t).length, 0); st.need = Math.min(s.need || st.total, st.total); r.count(0, st.need); if (s.aggro !== false) for (const t of arr(s.ent)) for (const e of r.all(t)) r.behave(e, 'attack'); },
    update(r, s, st) {
      let n = 0, best = null, bd = 1e9; const p = P(r);
      for (const t of arr(s.ent)) for (const e of r.all(t)) { if (e.beaten || isDown(e)) { e.beaten = true; n++; r.mark('t_' + e.id, null); continue; } const q = e.actor.pos; r.mark('t_' + e.id, q, { icon: 'enemy', color: '#ff3b2e', label: '' }); const d = p ? hyp(p.x, p.z, q.x, q.z) : 0; if (d < bd) { bd = d; best = q; } }
      if (n !== st.n) { st.n = n; r.count(n, st.need); } r.guide(bd > 40 ? best : null); return n >= st.need;
    },
    exit(r, s) { for (const t of arr(s.ent)) for (const e of r.all(t)) r.mark('t_' + e.id, null); r.count(null); r.guide(null); },
  },
  destroy: { enter(r, s, st) { HANDLERS.defeat.enter(r, { ...s, aggro: false }, st); }, update: (r, s, st, dt) => HANDLERS.defeat.update(r, s, st, dt), exit: (r, s, st) => HANDLERS.defeat.exit(r, s, st) },
  defend: {   // ent の車列が goal に着く前に need 台止める。allow 台まで通してよい
    enter(r, s, st) { HANDLERS.defeat.enter(r, { ...s, aggro: false }, st); st.g = r.pos(s.goal); st.through = 0; },
    update(r, s, st, dt) {
      r.mark('goal', st.g, { icon: 'home', color: '#7ee081', label: s.goalLabel || '守れ' }); let min = 1e9;
      for (const t of arr(s.ent)) for (const e of r.all(t)) { if (e.beaten || !e.actor) continue; const d = hyp(e.actor.pos.x, e.actor.pos.z, st.g.x, st.g.z); min = Math.min(min, d); if (d < (s.goalR || 14) && !e.through) { e.through = e.beaten = true; e.auto = null; st.through++; if (st.through > (s.allow || 0)) { r.fail(s.failText || '突破された'); return false; } } }
      if (min < 1e9) r.game.ui?.progressBar?.('defend', s.barLabel || '村までの距離', clamp(min / (s.span || 300), 0, 1)); return HANDLERS.defeat.update(r, s, st, dt);
    },
    exit(r, s, st) { r.mark('goal', null); r.game.ui?.progressBar?.('defend', '', null); HANDLERS.defeat.exit(r, s, st); },
  },
  survive: { update(r, s, st) { r.game.ui?.timer?.(Math.max(0, s.sec - st.t)); for (const w of s.waves || []) if (st.t >= w.t && !st['w' + w.t]) { st['w' + w.t] = 1; for (const e of arr(w.spawn)) r.spawn(e); } return st.t >= s.sec; }, exit(r) { r.game.ui?.timer?.(null); } },
  escape: {   // from から dist m 離れ、手配が消えたら完了
    enter(r, s, st) { st.q = r.pos(s.from || 'player'); if (s.wanted && (r.game.wanted?.level || 0) < s.wanted) r.game.wanted?.set?.(s.wanted); },
    update(r, s, st) {
      const p = P(r); if (!p) return false; const d = hyp(p.x, p.z, st.q.x, st.q.z), w = r.game.wanted?.level || 0, far = d >= (s.dist || 90), clear = s.wantedClear === false || w === 0;
      if (s.to) { const q = r.pos(s.to); r.mark('go', q, { icon: 'goal', label: s.toLabel || '' }); r.guide(q); return near(r, q, s.r || 6) && clear; }
      const t = far ? (clear ? null : '[[手配]]が消えるまで隠れろ（銭湯か塗り替えでも消える）') : null; if (t && st.msg !== t) { st.msg = t; r.objective(t); } return far && clear;
    },
    exit(r) { r.mark('go', null); r.guide(null); },
  },
  hide: {   // at から r m 以内で、見つからずに sec 秒
    enter(r, s, st) { st.q = r.pos(s.at); st.h = 0; },
    update(r, s, st, dt) {
      const seen = !!r.game.wanted?.seen && (r.game.wanted?.level || 0) > 0, inn = near(r, st.q, s.r || 5) && !(s.crouch && !(r.game.player?.crouching ?? true)); r.mark('go', st.q, { icon: 'goal', label: s.label || '隠れ場所' }); r.guide(inn ? null : st.q);
      if (inn && !seen) st.h += dt; else if (seen) st.h = Math.max(0, st.h - dt * 0.7); r.game.ui?.progressBar?.('hide', seen ? '見られている' : s.label || '息をひそめる', clamp(st.h / s.sec, 0, 1)); return st.h >= s.sec;
    },
    exit(r) { r.mark('go', null); r.guide(null); r.game.ui?.progressBar?.('hide', '', null); },
  },
  escort: {
    enter(r, s, st) { st.q = r.pos(s.at); const e = r.ent(s.ent); r.behave(e, 'follow'); },
    update(r, s, st) {
      const e = r.ent(s.ent); r.mark('go', st.q, { icon: 'goal', label: s.label || '' }); r.guide(st.q); if (!e?.actor) return near(r, st.q, s.r || 6); if (e.beaten) { r.fail(`${e.name}が気絶した`); return false; }
      const p = P(r), q = e.actor.pos, d = hyp(p.x, p.z, q.x, q.z), v = r.game.player?.vehicle; if (d > 9 && !e.riding) r.mark('esc', q, { icon: 'talk', color: '#7ee081', label: e.name }); else r.mark('esc', null);
      if (v && !e.riding && (v.def?.seats?.length ?? v.def?.seats ?? 1) > 1 && d < 6 && Math.abs(v.speed || 0) < 1.5) { e.riding = v; e.obj.enterVehicle?.(v); } else if (!v && e.riding) { e.riding = null; e.obj.leaveVehicle?.(); r.behave(e, 'follow'); }
      return near(r, st.q, s.r || 6) && (d < (s.r || 6) + 6 || !!e.riding) && (!v || Math.abs(v.speed || 0) < 2.5);
    },
    exit(r, s) { const e = r.ent(s.ent); if (e?.riding) { e.riding = null; e.obj.leaveVehicle?.(); } r.mark('go', null); r.mark('esc', null); r.guide(null); },
  },
  // ---- 遊び（activities の本物を使う）
  bet: { enter(r, s, st) { st.p = r.mini('horserace', { ...s }, (x) => { st.res = x || {}; }); st.q = r.pos(s.at || 'racetrack'); }, update(r, s, st) { if (!st.res) return false; r.result.bet = st.res; return true; } },
  rhythm: mini('taiso', '体操で負けた'), gateball: mini('gateball', '試合に負けた'), fish: mini('fishing', '魚に逃げられた'), pull: mini('daikon', '時間切れ'), horserace: mini('horserace', '入線できなかった'),
  sell: { update(r, s, st) { if (!st.off) { st.off = r.game.events.on('sold', (e) => { if (!s.shop || e.shop === s.shop) st.sum = (st.sum || 0) + e.yen; }); st.q = r.pos(s.at || s.shop || 'pawn'); if (!r.game.economy?.sellList?.(s.shop || 'pawn').length) return true; } r.mark('go', st.q, { icon: 'pawn', label: s.label || '' }); r.guide(st.q); return (st.sum || 0) >= (s.need || 1); }, exit(r, s, st) { st.off?.(); r.mark('go', null); r.guide(null); } },
};
function mini(name, lose) { return {
  enter(r, s, st) { st.res = null; r.mini(name, s, (x) => { st.res = x || { win: false }; }); },
  update(r, s, st) { if (!st.res) return false; r.result[name] = st.res; if (st.res.win || s.mustWin === false) return true; r.fail(st.res.reason || s.loseText || lose); return false; },
  exit(r) { r.stopMini(); },
}; }
