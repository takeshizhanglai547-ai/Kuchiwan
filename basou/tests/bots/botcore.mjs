// 任務を実際の完了判定で最後まで進めるボット。移動だけ瞬間移動を使う。ブラウザ(window.__bs)でも node の模擬環境でも同じ関数を使う。
// 自己完結の関数にしておくこと（page.evaluate へ文字列で渡すため、外の変数を参照しない）。
export async function botMain(bs, opts = {}) {
  const g = bs.game, M = g.missions, log = [], nap = () => new Promise((r) => setTimeout(r, 0)); const { ids = null, failTest = false, maxSec = 420, verbose = false } = opts;
  M.autoChoice = true; if (g.interact) g.interact.suspended = false; const me = () => g.player.actor.pos, hyp = Math.hypot; const wantedClears = {};
  const step = async (n = 1) => { bs.step(n); if (nap) await nap(); };
  const tp = (x, z, h = 0) => { g.player.teleport(x, z, h); };
  const hold = async (a, n) => { g.input.setVirtual(a, 1); await step(n); g.input.setVirtual(a, 0); await step(2); };
  const press = async (a) => hold(a, 3);
  const near = (q, r) => { const p = me(); return hyp(p.x - q.x, p.z - q.z) < r; };
  const hit = (a, dmg = 18) => { const p = me(); a.takeHit({ dmg, dir: { x: 0, y: 0, z: 1, clone() { return { ...this }; } }, force: 3, from: g.player.actor, weapon: 'cane', type: 'blunt' }); };
  const useIt = async (h, sec = 0.3) => { for (let k = 0; k < 4; k++) { const id = g.interact.current?.id; g.input.setVirtual('interact', 1); await step(Math.ceil((sec + 0.25) * 60)); g.input.setVirtual('interact', 0); await step(4); if (id === h.id || !g.interact.list.includes(h)) return; await step(20); } };
  const getIn = async (v) => { if (!v || g.player.vehicle === v) return; if (g.player.vehicle) g.player.vehicle.exit(g.player, { silent: true }); const p = v.actor.pos, h = v.heading || 0; tp(p.x + Math.cos(h) * 1.4, p.z - Math.sin(h) * 1.4, h); await step(4); await press('enter'); for (let k = 0; k < 90 && g.player.vehicle !== v; k++) await step(2); if (g.player.vehicle !== v) { log.push('  乗車キーで乗れず直接乗車 ' + v.type); if (g.player.enterVehicle) g.player.enterVehicle(v, true); else v.enter(g.player, 0); await step(2); } };
  const out = async () => { if (g.player.vehicle) { g.player.vehicle.exit(g.player, { silent: true }); await step(2); } };
  const drive1 = async (r) => {
    if (r.cut.active) { await step(20); await press('interact'); return; } const s = r.s, st = r.st; if (!s) { await step(5); return; } const T = s.type;
    if (g.activities?.playing) { const m = g.activities.mini; m.auto = true; if (m.o?.ride && m.pl && m.phase === 'run' && m.mine) { const S = m.pl.s + 1.05, q = m.at(Math.max(0, S), 5); m.mine.teleport(q.x, q.z, q.heading); await step(3); return; } await step(30); return; }
    const V = s.vehicle ? r.ent(s.vehicle) : null; if (V && !V.phantom && V.obj && g.vehicles?.spawn && !V.wrecked) await getIn(V.obj); if ((r !== M.runner && r !== M.event) || r.s !== s) return;
    if (['goto', 'drive'].includes(T)) { if (!st.q) { await step(10); return; } if (s.onFoot) await out(); if (!near(st.q, st.r * 0.8)) tp(st.q.x, st.q.z, 0); await step(15); }
    else if (T === 'race') { if (st.go > 0) { await step(20); return; } const q = st.pts[st.k]; tp(q.x, q.z, 0); await step(20); }
    else if (T === 'talk') { await out(); const q = st.pt(); tp(q.x + 0.8, q.z + 0.8); await step(6); await useIt(st.h); await step(4); }
    else if (['deliver', 'interact', 'steal'].includes(T)) { const pt = st.points.find((p) => !p.done); if (T === 'steal' && st.val >= s.need && st.exit) { tp(st.exit.x, st.exit.z); await step(20); return; } if (!pt) { await step(10); return; } const q = pt.where(); if (!(s.fromVehicle)) await out(); tp(q.x + 0.5, q.z + 0.5); await step(6); await useIt(pt.h, pt.h.hold); if (!pt.done) await step(20); }
    else if (T === 'collect') { const c = st.items.find((x) => !x.got); if (c) tp(c.q.x, c.q.z); await step(8); }
    else if (T === 'chase') { const e = r.ent(s.ent); if (!e?.actor) { await step(5); return; } const q = e.actor.pos; if (st.mode === 'down') { await out(); tp(q.x + 1, q.z + 0.6); await step(3); if (!e.actor.down) hit(e.actor); await step(12); } else { const h = e.actor.heading || 0; const R = Math.min(5.5, (s.r || 8) * 0.5); tp(q.x - Math.sin(h) * R, q.z - Math.cos(h) * R, h); await step(st.mode === 'toss' ? 3 : 20); if (st.mode === 'toss' && (st.cool || 0) <= 0 && g.interact.current === st.h) await press('interact'); } }
    else if (['defeat', 'destroy', 'defend'].includes(T)) { const tags = [].concat(s.ent); let e = null; for (const t of tags) e = e || r.all(t).find((x) => !x.beaten); if (e?.actor) { const q = e.actor.pos; if (!g.player.vehicle) tp(q.x + 1.3, q.z + 0.4); await step(2); if (!e.actor.down && !e.beaten) hit(e.actor, e.kind === 'vehicle' ? 120 : 30); if (g.player.actor.hp < 50) g.economy.heal(100, 100); } await step(6); }
    else if (T === 'escape') { const q = s.to ? r.pos(s.to) : { x: st.q.x + (s.dist || 90) + 12, z: st.q.z }; let x = q.x, z = q.z; if (!s.to && Math.abs(x) > 480) x = st.q.x - (s.dist || 90) - 12; if (!near({ x, z }, 8)) tp(x, z); await step(60); if (st.t > 6 && (g.wanted?.level || 0) > 0) { wantedClears[r.def.id] = 1; g.wanted.clear(); } }
    else if (T === 'hide') { if (!near(st.q, 3)) tp(st.q.x, st.q.z); await step(60); if ((g.wanted?.seen) && st.t > 20) { wantedClears[r.def.id] = 1; g.wanted.clear(); } }
    else if (T === 'escort') { const e = r.ent(s.ent), q = e?.actor?.pos; const car = [...r.ents.values()].flat().find((x) => x.kind === 'vehicle' && !x.phantom); if (car && !e.riding) { await getIn(car.obj); tp(q.x + 3.2, q.z + 1.5); await step(90); if (!e.riding) { log.push('  同乗しなかった'); } } if (e.riding || !car) { if (!e.riding && e.obj.teleport) e.obj.teleport(st.q.x + 1, st.q.z + 1); tp(st.q.x, st.q.z); await step(90); } }
    else await step(20);
  };
  const run = async (id) => {
    const d = M.def(id), t0 = g.time.t, y0 = g.economy.yen; let types = new Set(), failed = false, why = null, guard = 0; const off = [g.events.on('mission:fail', (e) => { why = e.reason; if (verbose) log.push(`  失敗 ${e.reason} ${M.runner?.i ?? ''}`); }), g.events.on('mission:step', (e) => { types.add(e.type); if (verbose) log.push(`  ${id}#${e.i} ${e.type} ${e.text || ''}`); })];
    if (!M.start(id, { force: true })) { off.forEach((f) => f()); return { id, ok: false, why: '始められない' }; } let fails = 0;
    while (g.time.t - t0 < maxSec && guard++ < 6000) {
      if (M.done.has(id) && !M.active) break; const r = M.runner;
      if (!r) { if (M.active) { fails++; if (!failed && failTest) failed = true; if (fails > 4) break; await step(200); M.retry('checkpoint'); await step(5); continue; } break; }
      if (failTest && !failed && r.i >= Math.min(d.steps.length - 1, Math.max(1, (d.steps.length / 2) | 0)) && r.st?.t > 0.05 && !r.cut.active && r.state === 'running') { failed = true; if (opts.arrest && g.wanted) { await out(); g.wanted.set(2); let k = 0; while (M.runner === r && k++ < 1500) { g.wanted.nearCops = 4; await step(1); } log.push(`  逮捕まで${(k / 60).toFixed(1)}秒 ${why || ''} 手配${g.wanted.level}`); if (M.runner === r) r.fail('逮捕が失敗にならなかった'); } else r.fail('試験のための失敗'); continue; }
      await drive1(r);
    }
    off.forEach((f) => f()); const ok = M.done.has(id) && !M.active; if (!ok) { const r = M.runner; why = `${why || ''} 止まった手順=${r ? `${r.i}:${r.s?.type}` : 'なし'} phase=${M.phase}`; M.abandon(); } if (g.player.vehicle) await out(); await step(5);
    return { id, title: d.title, ok, sec: +(g.time.t - t0).toFixed(1), fails, why, gain: g.economy.yen - y0, types: [...types], wantedForced: !!wantedClears[id] };
  };
  const runEvent = async (id) => {
    const t0 = g.time.t, y0 = g.economy.yen, c0 = M.counts[id] || 0, types = new Set(); if (!M.startEvent(id)) return { id, ok: false, why: '始められない' }; let guard = 0, last = '';
    while (M.event && g.time.t - t0 < 140 && guard++ < 1500) { const r = M.event; if (g.state === 'menu') { log.push('  '+id+' 途中で品書きが開いた'); g.setState('play'); } if (r.s) { types.add(r.s.type); last = `${r.i}:${r.s.type}`; } await drive1(r); }
    const ok = (M.counts[id] || 0) > c0; if (M.event) M._endEvent(); if (g.player.vehicle) await out(); await step(5); return { id, title: M.def(id).title, ok, sec: +(g.time.t - t0).toFixed(1), why: ok ? null : `止まった手順=${last}`, gain: g.economy.yen - y0, types: [...types] };
  };
  const res = []; for (const id of ids || M.list.filter((m) => m.kind === 'story').map((m) => m.id)) { if (g.player.actor.hp <= 0 || g.player.down) { await step(600); } res.push(await (M.def(id)?.kind === 'event' ? runEvent(id) : run(id))); }
  return { res, log, state: bs.state?.() };
}
