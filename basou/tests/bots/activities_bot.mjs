#!/usr/bin/env node
// 実ゲームで自由時間の遊び・出来事・携帯・幕開け・記録を一通り動かす。使い方: tools/heavy.sh node tests/bots/activities_bot.mjs [mini,event,misc]
import { open } from '../../tools/shoot.mjs'; import { botMain } from './botcore.mjs';
const what = (process.argv[2] || 'mini,event,misc').split(','); const s = await open({ w: 480, h: 270, quality: 'low' }); let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log((c ? 'OK   ' : 'FAIL ') + n, typeof x === 'string' ? x : JSON.stringify(x)); };
try {
  if (what.includes('mini')) for (const [n, o, p] of [['fishing', {}, 'fish'], ['daikon', {}, [-41, -66.5]], ['taiso', { song: 'taiso1' }, [-198.5, 137.5]], ['taiso', { song: 'ondo' }, [-198.5, 137.5]], ['gateball', { level: 0.2, turns: 5 }, [-160, 126]], ['horserace', { horse: 5, stake: 500 }, [317, 181]]]) {
    const r = await s.page.evaluate(async ([n, o, p]) => { const B = window.__bs, G = B.game; if (G.state !== 'play') G.setState('play'); const f = G.data.activities.fishing.spots[0]; const q = p === 'fish' ? [f.x, f.z] : p; G.player.teleport(q[0], q[1], 0); let out = null; if (!G.activities.play(n, o, (r) => { out = r; })) return { why: '始められない' }; G.activities.mini.auto = true; const t0 = G.time.t; for (let k = 0; k < 500 && !out; k++) { B.step(30); if (k % 20 === 0) await new Promise((r) => setTimeout(r, 0)); } return { ...out, sec: +(G.time.t - t0).toFixed(1), left: !!G.activities.playing, ctl: G.state }; }, [n, o, p]);
    ok(`遊び ${n} ${o.song || ''}`, r && r.sec < 249 && !r.left && !r.why && !r.aborted, r);
  }
  if (what.includes('event')) { const ids = await s.page.evaluate(() => window.__bs.game.data.missions.events.map((e) => e.id)); for (const id of ids) { const r = await s.page.evaluate(([src, o]) => (0, eval)(`(${src})`)(window.__bs, o), [botMain.toString(), { ids: [id] }]); ok(`出来事 ${id}`, r.res[0].ok, r.res[0]); } }
  if (what.includes('misc')) {
    const r = await s.page.evaluate(async () => {
      const B = window.__bs, G = B.game, o = {}, M = G.missions, nap = (n = 5) => new Promise((r) => setTimeout(r, n)); localStorage.clear(); const real = G.ui.choice; let pick = 0; G.ui.choice = async () => pick;
      // 触れる物: 近づいて E
      const use = async (re, c = 0) => { pick = c; const h = G.interact.list.find((x) => re.test(x.id) && (!x.enabled || x.enabled())); if (!h) return null; const q = h.getPos ? h.getPos() : h.pos; G.player.teleport(q.x + 0.3, q.z + 0.3, 0); B.step(6); const id = G.interact.current?.id; G.input.setVirtual('interact', 1); B.step(Math.ceil(((h.hold || 0) + 0.2) * 60)); G.input.setVirtual('interact', 0); B.step(5); await nap(); B.step(5); await nap(); return id === h.id; };
      G.sky.setHour(10); o.jizo = await use(/^jizo/); o.jizoN = Object.keys(G.activities.state.jizo).length; o.vend = await use(/^vend/); o.mujin = await use(/^mujin/); const y = G.economy.yen; o.yen = y; G.economy.add(5000, 'test');
      // 携帯
      const app = (k) => G.activities.phoneApps().find((a) => a.label.includes(k)); app('用事').run(); await nap(); o.way = !!G.ui.waypoint; pick = 1; app('馬券').run(); await nap(); o.tele = !app('馬券').enabled; B.step(60 * 26); o.teleDone = app('馬券').enabled; app('運勢').run(); o.luck = !app('運勢').enabled;
      // 記録の往復
      M.done.add('m01'); M.done.add('m02'); G.economy.flags.mod_senior = true; G.player.teleport(-52, 46, 1); B.step(5); const snap = JSON.stringify(G.save.snapshot().econ.yen); o.saved = G.save.save('auto'); G.systems.reset(); B.step(5); o.resetYen = G.economy.yen; o.resetDone = M.done.size; o.loaded = G.save.load('auto'); B.step(30); o.done = [...M.done].join(); o.yenBack = JSON.stringify(G.economy.yen) === snap; o.senior = G.vehicles.list.filter((v) => v.owned).map((v) => v.type).join(); o.next = M.isAvailable('m03');
      // 幕開け
      G.systems.reset(); G.events.emit('game:new', {}); o.open = !!M.opening; for (let k = 0; k < 60 && M.opening?.introing; k++) { B.press('interact', 2); B.step(20); } o.play = G.state; for (let k = 0; k < 30 && M.opening?.s?.type === 'learn'; k++) { if (M.opening.s.action === 'phone') G.events.emit('phone:call', {}); G.input.setVirtual('moveY', 1); B.step(60); B.render(); } G.input.setVirtual('moveY', 0);
      const v = M.opening?.ent('car')?.obj; o.car = v?.type; if (v) { const p = v.actor.pos, h = v.heading; G.player.teleport(p.x + Math.cos(h) * 1.4, p.z - Math.sin(h) * 1.4, h); B.step(5); B.press('enter', 3); B.step(200); } o.inCar = G.player.vehicle === v; o.step = M.opening?.s?.type; for (let k = 0; k < 3; k++) { const q = M.opening?.st?.q; if (q) G.player.teleport(q.x, q.z, 0); B.step(30); } o.openEnd = !M.opening; o.seniors = G.vehicles.list.filter((x) => x.owned || (x.playerOwned && /senior/.test(x.type))).length;
      G.player.vehicle?.exit(G.player, { silent: true }); B.step(30); o.m01 = await use(/^give_m01$/); o.active = M.active?.id; G.ui.choice = real; return o;
    });
    console.log(JSON.stringify(r)); ok('地蔵・自販機・無人販売', r.jizo && r.jizoN === 1 && r.vend && r.mujin); ok('携帯', r.way && r.tele && r.teleDone && r.luck); ok('記録の往復', r.saved && r.loaded && r.resetDone === 0 && r.resetYen === 3000 && r.done === 'm01,m02' && r.yenBack && r.senior === 'seniorcar_mod' && r.next); ok('幕開け', r.open && r.play === 'play' && r.car === 'seniorcar' && r.inCar && r.step === 'goto' && r.openEnd && r.seniors === 1); ok('最初の任務', r.m01 && r.active === 'm01');
  }
} finally { if (s.errors.length) { bad++; console.log('ERRORS', [...new Set(s.errors)].slice(0, 10).join('\n').slice(0, 2500)); } if (s.warnings.length) console.log('WARN', [...new Set(s.warnings)].slice(0, 8).join('\n').slice(0, 900)); await s.close(); }
console.log(bad ? `BOT FAILED (${bad})` : 'BOT PASSED'); process.exit(bad ? 1 : 0);
