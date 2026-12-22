// 任務の管理。物語任務・寄り道(side)・街の出来事(event)を同じ Runner で動かす。game.missions
//   start(id,{force}) / fail(reason) / complete() / abandon() / retry('checkpoint'|'start') / available() / list / done / active
import { Runner } from './runner.js';
import { HANDLERS } from './steps.js';
import { makeKeyLight } from './cutscene.js';
import { resolvePos, playerPos, hyp } from './util.js';

/** 任務を初めて終えたあとに一度だけ出す案内 */
const TIPS = {
  m01: ['橙の印は[[任務]]、緑の印は[[寄り道]]。地図（[[M]]）でいつでも見られる。', '見られて通報されると[[星]]がつく。見えない所でじっとしていれば消える。'],
  m02: ['[[改造シニアカー]]は庭に置いてある。遠いときは[[携帯電話]]でキヨに頼めば届く。', '県道の旗は[[シニアGP]]。銅でも賞金は出る。'],
  m03: ['いただいた物は[[質屋 まるふく]]で金になる。村の自販機の下も見ておくといい。', '縁側か布団で休むと[[全快]]して記録がつく。'],
  m04: ['草競馬場では、いつでも[[賭ける]]ことも[[乗る]]こともできる。'],
};
export default (game) => {
  const tips = [];
  const byId = new Map(); let hooks = [], pend = null, evCool = 45, lastEvent = null, evRng = null;
  const api = {
    name: 'missions', order: 270, active: null, runner: null, event: null, opening: null, left: null, done: new Set(), counts: {}, best: {}, phase: 'idle', autoChoice: false, HANDLERS,
    get list() { return [...byId.values()].filter((m) => m.kind !== 'event').map((m) => ({ id: m.id, title: m.title, sub: m.sub || '', kind: m.kind, no: m.no, giver: m.giver, poi: m.poi, reward: m.reward, done: api.done.has(m.id), available: api.isAvailable(m.id), desc: m.desc || '', pos: api.markerPos(m) })); },
    init() {
      game.missions = api; makeKeyLight(game); evRng = game.rng?.stream('events'); byId.clear();
      const D = game.data.missions || { missions: [], sides: [], events: [] };
      D.missions?.forEach((m, i) => byId.set(m.id, Object.assign(m, { kind: 'story', no: i + 1 }))); D.sides?.forEach((m) => byId.set(m.id, Object.assign(m, { kind: m.kind || 'side' }))); D.events?.forEach((m) => byId.set(m.id, Object.assign(m, { kind: 'event' }))); game.data.activities?.gp?.forEach((m) => byId.set(m.id, Object.assign(m, { kind: 'gp' })));
      const ev = game.events; ev.on('game:new', () => api.startOpening()); ev.on('mission:pass', (e) => { if (e.first && TIPS[e.id]) tips.push(...TIPS[e.id].map((t, i) => ({ t: i ? 8.5 : 7, text: t }))); }); ev.on('player:ko', () => { if (api.runner && !api.runner.outroing) api.runner.fail('[[ウメ]]、気絶'); if (api.event) api._endEvent(); });
      ev.on('player:arrested', () => { if (api.runner && !api.runner.outroing) api.runner.fail('[[駐在所]]に連れて行かれた'); if (api.event) api._endEvent(); });
    },
    reset() { api._kill(); api._endEvent(); tips.length = 0; api.done.clear(); api.counts = {}; api.best = {}; api.phase = 'idle'; api.refresh(); },
    def: (id) => byId.get(id) || null,
    markerPos(m) { const s = m.at || (m.poi ? { poi: m.poi, front: 10 } : null); return s ? resolvePos(game, s) : null; },
    isAvailable(id) {
      const m = byId.get(id); if (!m) return false; if (api.done.has(id) && (m.kind === 'story' || !m.repeat)) return false; if (m.kind === 'gp') return !m.requires || m.requires.every((r) => api.done.has(r));
      if (m.rep != null && (game.economy?.rep ?? 0) < m.rep) return false; return (m.requires || []).every((r) => api.done.has(r));
    },
    inHours(m) { const h = game.sky?.hour; if (!m.hours || h == null) return true; const [a, b] = m.hours; return a <= b ? h >= a && h < b : h >= a || h < b; },
    available() { return [...byId.values()].filter((m) => m.kind !== 'event' && api.isAvailable(m.id)); },
    // ---- 受注点
    refresh() {
      for (const h of hooks) h.remove(); hooks = [];
      for (const m of byId.values()) {
        if (m.kind === 'event') continue; const id = 'give_' + m.id; if (api.active || !api.isAvailable(m.id)) { game.ui?.marker?.(id, null); continue; }
        const q = api.markerPos(m); if (!q) continue; const col = m.kind === 'story' ? '#ffb01f' : m.kind === 'gp' ? '#5bc0ff' : '#9be08a';
        game.ui?.marker?.(id, { x: q.x, y: q.y, z: q.z, color: col, icon: m.kind === 'story' ? 'mission' : m.kind === 'gp' ? 'flag' : 'side', label: m.title });
        const h = game.interact?.register({ id, pos: q, radius: 3, priority: m.kind === 'story' ? 4 : 2, vehicle: 'any', label: () => (api.inHours(m) ? `${m.kind === 'gp' ? 'タイム計測' : '任務'}「${m.title}」を始める` : `「${m.title}」は${m.hours[0]}時から`), enabled: () => !api.active && api.phase === 'idle', onUse: () => { if (!api.inHours(m)) { api._offerWait(m); return; } api.start(m.id); } }); if (h) hooks.push(h);
      }
    },
    async _offerWait(m) { const i = await game.ui?.choice?.(`「${m.title}」は${m.hours[0]}時から`, [{ label: 'その時間まで待つ', sub: '縁石に座って待つ' }, { label: 'やめておく' }]); if (i === 0) { await game.ui?.fade?.(1, 0.5); game.sky?.setHour?.(m.hours[0] + 0.05); await game.ui?.fade?.(0, 0.5); api.start(m.id); } },
    // ---- 開始・終了
    start(id, { force = false, from = 0, flags = null, pos = null, intro = true } = {}) {
      const m = byId.get(id); if (!m || api.active) return false; if (!force && !api.isAvailable(id)) return false; if (m.kind === 'event') return api.startEvent(id);
      api._endEvent(); game.activities?.stop?.(true); api._kill(); api.active = m; tips.length = 0; api.left = null; api.phase = 'running'; pend = null;
      if (from === 0) { game.wanted?.clear?.(); if (m.kind !== 'gp') game.ui?.missionTitle?.(m.title, m.kind === 'story' ? `任務 ${m.no}` : '寄り道'); }
      if (m.hour != null && from === 0) game.sky?.setHour?.(m.hour); if (m.weather) game.sky?.setWeather?.(m.weather, 3); if (m.music) game.audio?.music?.(m.music);
      const r = api.runner = new Runner(game, m, { onPass: (res) => api._passed(m, res), onFail: (why) => api._failed(m, why) });
      if (from === 0) { api.ammo = null; } api.refresh(); game.events.emit('mission:start', { id, kind: m.kind }); r.start(from, { flags, pos, intro }); return true;
    },
    _passed(m, res) {
      api.runner = null; api.active = null; api.phase = 'idle'; const first = !api.done.has(m.id); api.done.add(m.id); api.counts[m.id] = (api.counts[m.id] || 0) + 1; const st = [], E = game.economy;
      let yen = first ? m.reward || 0 : Math.round((m.reward || 0) * (m.repeatRate ?? 0.6) / 10) * 10;
      if (m.medals) { const t = res.time || 999, k = m.medals.findIndex((x) => t <= x), bk = api.best[m.id]; st.push(['記録', t.toFixed(2) + '秒'], ['メダル', ['金', '銀', '銅'][k] || 'なし']); const old = bk ? m.medals.findIndex((x) => bk <= x) : -1; yen = k >= 0 && (old < 0 || k < old) ? [m.reward, m.reward * 0.5, m.reward * 0.25][k] : 0; if (!bk || t < bk) { api.best[m.id] = t; if (bk) st.push(['自己新', `${(bk - t).toFixed(2)}秒短縮`]); } }
      for (const b of m.bonus || []) { const ok = b.kind === 'time' ? res.sec <= b.sec : b.kind === 'noHurt' ? !res.hurt : b.kind === 'noWanted' ? !(res.wanted > 0) : b.kind === 'stolen' ? (res.stolen || 0) >= b.yen : false; st.push([b.text, ok ? `+${b.reward.toLocaleString('ja-JP')}円` : '×']); if (ok) yen += b.reward; }
      if (yen) E?.add?.(yen, 'mission'); if (m.repGain) { E?.addRep?.(m.repGain * (first ? 1 : 0.4), m.title); st.push(['村の評判', E?.repTitle?.() || '']); } if (first) for (const it of m.items || []) E?.grant?.(it); if (first && m.flag && E) E.flags[m.flag] = true; if (first && m.flag === 'mod_senior') game.events.emit('seniormod', {});
      if (m.music) game.audio?.music?.(null); game.audio?.play?.('mission_pass'); game.ui?.missionPassed?.(m.title, yen, st); game.events.emit('mission:pass', { id: m.id, reward: yen, first, kind: m.kind }); api.refresh(); if (first && m.id === 'm12') game.events.emit('story:end', {});
      evCool = Math.max(evCool, 40);
    },
    _failed(m, why) {
      const r = api.runner; api.phase = 'failed'; api.failT = 0; api.cp = { ...r.checkpoint }; r.cleanup(); api.runner = null; if (m.music) game.audio?.music?.(null); game.ui?.missionFailed?.(why); game.audio?.play?.('mission_fail'); game.events.emit('mission:fail', { id: m.id, reason: why }); api.reason = why;
    },
    fail(reason = '失敗') { api.runner?.fail(reason); },
    /** 強制完了（デバッグ・UI用。ボットは使わない） */
    complete() { const r = api.runner; if (!r) return; r._exitStep(); r.cut.end(true); r.state = 'running'; r._pass(); },
    abandon() { const m = api.active; if (!m) return; if (api.runner) { const r = api.runner; r.state = 'aborted'; r.cleanup(); } api._close(); if (m.music) game.audio?.music?.(null); game.events.emit('mission:fail', { id: m.id, reason: '中止', aborted: true }); api.refresh(); },
    retry(where = 'checkpoint') {
      const m = api.active; if (!m) return false; const cp = where === 'checkpoint' ? api.cp : null; if (api.runner) { api.cp = { ...api.runner.checkpoint }; api.runner.state = 'aborted'; api.runner.cleanup(); api.runner = null; }
      const c = cp || (where === 'checkpoint' ? api.cp : null); api._close(); game.wanted?.clear?.(); game.economy?.heal?.(999, 100); const L = api.left; api.left = null;
      if (L && game.vehicles?.list?.includes(L)) { if (game.player?.vehicle === L) L.exit?.(game.player, { silent: true }); game.vehicles.despawn?.(L); }   // 前の挑戦で乗っていた車は、代わりが出るので片づける
      if (c && c.i > 0) { api.start(m.id, { force: true, from: c.i, flags: c.flags, pos: c.pos, intro: false }); if (c.pos && api.runner) { api.runner.place({ x: c.pos.x, z: c.pos.z, h: c.pos.heading }); api.runner.checkpoint.pos = c.pos; api._reseat(c); } }
      else { const q = api.markerPos(m); if (q) { game.player?.teleport?.(q.x, q.z, q.heading); } api.start(m.id, { force: true, intro: false }); if (m.stage) api.runner?.place(m.stage); }
      return true;
    },
    /** 乗っていた手順からやり直すときは、その車をそばに出して座らせる */
    _reseat(c) { const r = api.runner, s = r.s, P = game.player, e = s?.vehicle && r.ent(s.vehicle), v = e?.obj; if (!v || e.phantom || !P?.enterVehicle || !r.steps.slice(0, r.i).some((x) => x.type === 'drive' && x.vehicle === s.vehicle)) return; v.teleport?.(c.pos.x, c.pos.z, c.pos.heading); P.enterVehicle(v, true); game.cam?.snap?.(c.pos.heading); },
    _close() { api.active = null; api.phase = 'idle'; pend = null; game.ui?.closeChoice?.(); },
    // ---- 幕開け。題名画面の「始める」(game:new) から。会話と手ほどきだけで、任務の数には入らない
    startOpening() {
      const d = game.data.missions?.opening; if (!d || api.active || api.opening || api.done.size) return false; api._endEvent(); if (d.hour != null) game.sky?.setHour?.(d.hour);
      const end = () => { const r = api.opening; api.opening = null; if (r && r.state !== 'done') { r.state = 'aborted'; r.cleanup(); } };
      const r = api.opening = new Runner(game, d, { onPass: () => { api.opening = null; game.events.emit('opening:end', {}); game.ui?.help?.('橙の印に近づいて[[E]]。村の用事は、だいたいこれで始まる。', 8); if (game.isTouch) game.ui?.help?.('橙の印に近づいて、出てきたボタンを押す。村の用事は、だいたいこれで始まる。', 8); }, onFail: end });
      r.optional = true; r.start(); return true;
    },
    _kill() { if (api.opening) { const r = api.opening; api.opening = null; r.state = 'aborted'; r.cleanup(); } if (api.runner) { api.runner.state = 'aborted'; api.runner.cleanup(); api.runner = null; } api.active = null; pend = null; },
    async _offer() {
      const m = api.active, tok = (pend = {}); api.phase = 'offer'; if (!game.ui?.choice || api.autoChoice) { api.autoChoice ? (api.phase = 'wait') : api.abandon(); return; }
      let i = 2; try { i = await game.ui.choice(`任務失敗 — ${api.reason}`, [{ label: 'さっきの所からやり直す', enabled: api.cp?.i > 0 }, { label: '最初からやり直す' }, { label: 'あきらめて帰る', sub: '受けた場所でまた始められる' }]); } catch { /* あきらめる扱い */ }
      if (pend !== tok || api.active !== m) return; if (i === 0) api.retry('checkpoint'); else if (i === 1) api.retry('start'); else api.abandon();
    },
    // ---- 街の出来事
    startEvent(id, at = null) {
      const m = byId.get(id); if (!m || m.kind !== 'event' || api.event || api.active) return false; const p = playerPos(game); if (!p) return false;
      const s = at || game.world?.spawnPointNear?.(p.x, p.z, 16, 34) || { x: p.x + 14, z: p.z + 8 }; m._at = s; const def = { ...m, steps: JSON.parse(JSON.stringify(m.steps).replace(/"@here"/g, JSON.stringify({ x: +s.x.toFixed(1), z: +s.z.toFixed(1) }))) };
      const r = api.event = new Runner(game, def, { quiet: true, onPass: () => { api.event = null; api.counts[id] = (api.counts[id] || 0) + 1; if (m.reward) game.economy?.add?.(m.reward, 'event'); if (m.repGain) game.economy?.addRep?.(m.repGain, m.title); game.ui?.toast?.(`${m.title}　${m.reward ? '+' + m.reward.toLocaleString('ja-JP') + '円' : '解決'}`, 'star'); game.events.emit('event:pass', { id }); evCool = 90; }, onFail: () => { api._endEvent(); evCool = 60; } });
      r.home = s; lastEvent = id; game.ui?.toast?.(m.title, 'event'); game.events.emit('event:start', { id }); r.start(); return true;
    },
    _endEvent() { const r = api.event; if (!r) return; api.event = null; if (r.state !== 'done') { r.state = 'aborted'; r.cleanup(); } },
    _events(dt) {
      const r = api.event; if (r) { try { r.update(dt); } catch (e) { console.warn('[missions] 出来事を中止', e); api._endEvent(); return; } const p = playerPos(game); if (api.event && p && (r.t0 > (r.def.maxSec || 150) || hyp(p.x, p.z, r.home.x, r.home.z) > (r.def.leash || 260))) { api._endEvent(); evCool = 50; } return; }
      if (api.active || game.activities?.playing || game.params?.test && !api.eventsOn || api.opening || api.done.size === 0) return; const P = game.player; if (!P || (game.wanted?.level || 0) > 0) return;
      evCool -= dt; if (evCool > 0) return; evCool = 55 + (evRng?.next?.() ?? 0.5) * 80; const p = playerPos(game), list = [...byId.values()].filter((m) => m.kind === 'event' && m.id !== lastEvent && api.inHours(m) && (!m.onFoot || !P.vehicle) && (!m.near || m.near.some((id) => { const q = resolvePos(game, id); return hyp(q.x, q.z, p.x, p.z) < 90; })) && (!m.minYen || game.economy.yen >= m.minYen)); if (list.length) api.startEvent(evRng.pick(list).id);
    },
    update(dt) {
      if (api.runner) {
        api.runner.result.sec = api.runner.t0;
        try { api.runner.update(dt); } catch (e) { console.error('[missions] 手順で例外:', e); const r = api.runner; if (r) { r.state = 'running'; r.outroing = false; r.fail('段取りがこんがらがった'); } }
      } else if (api.phase === 'failed') { api.failT += dt; const down = game.player?.down || game.player?.actor?.down || game.player?.respawning; if (api.failT > 3.6 && (!down || api.failT > 9)) api._offer(); }
      if (api.opening) { try { api.opening.update(dt); } catch (e) { console.warn('[missions] 幕開けを中止', e); api._kill(); } }
      if (tips.length && !api.active && !api.opening && game.state === 'play' && (tips[0].t -= dt) < 0) game.ui?.help?.(tips.shift().text, 7.5);
      api._events(dt);
    },
    // ---- 保存
    serialize: () => ({ done: [...api.done], counts: api.counts, best: api.best }),
    restore(d) { api._kill(); api._endEvent(); api.phase = 'idle'; api.done = new Set((d?.done || []).filter((id) => byId.has(id))); api.counts = { ...(d?.counts || {}) }; api.best = { ...(d?.best || {}) }; api.refresh(); },
    completion() { const S = [...byId.values()].filter((m) => m.kind === 'story'), Q = [...byId.values()].filter((m) => m.kind === 'side'), g = [...byId.values()].filter((m) => m.kind === 'gp'); return { story: [S.filter((m) => api.done.has(m.id)).length, S.length], side: [Q.filter((m) => api.done.has(m.id)).length, Q.length], gp: [g.filter((m) => api.best[m.id] && api.best[m.id] <= (m.medals?.[2] || 999)).length, g.length] }; },
  };
  game.missions = api; return api;
};
