// 携帯電話に並べる任務・遊び側の項目。UI は game.activities.phoneApps() → [{icon,label,sub,enabled,run}] を呼ぶ
import { MINIS } from './games/minis.js';
import { runRace } from './games/core.js';
import { playerPos, hyp, yenText } from './util.js';
const LUCK = [
  ['大吉', '腰が軽い。今日なら[[塀を越えられる]]。', 100], ['中吉', '探し物は、[[頭の上]]にある。眼鏡なら。', 60], ['吉', '拾いものあり。[[持ち主]]もあり。', 40], ['小吉', '昼寝によし。[[畑の真ん中]]は避ける。', 30],
  ['末吉', '待ち人来たる。ただし[[集金]]。', 0], ['凶', '北の方角に[[重機]]。', 0], ['大凶', 'これより下はない。[[安心して暴れてよい]]。', 0], ['判定不能', 'この年齢は、うちの占いの[[対象外]]です。', 0]];
export function phoneApps(game, api, { task, choice, say, toast }) {
  const E = game.economy, M = game.missions, D = game.data.activities; let tele = null;   // tele: 結果待ちの電話投票
  const jobs = () => (M?.list || []).filter((m) => m.available && m.pos && !(m.kind === 'gp' && M.best[m.id]));
  const openRace = () => { const h = game.sky?.hour ?? 12; return h >= D.race.hours[0] && h < D.race.hours[1]; };
  const day = () => game.sky?.day ?? 1;
  return {
    reset() { tele = null; }, get pending() { return tele; },
    list() {
      const J = jobs(), busy = !!M?.active;
      return [
        { icon: 'mission', label: '用事の控え', sub: busy ? '今の用事が先' : J.length ? `${J.length}件。選ぶと道案内` : '頼まれごとは、ない', enabled: !busy && J.length > 0, run: () => task(async () => {
          const p = playerPos(game), L = J.map((m) => ({ m, d: p ? hyp(m.pos.x, m.pos.z, p.x, p.z) : 0 })).sort((a, b) => (a.m.kind === 'story' ? 0 : 1) - (b.m.kind === 'story' ? 0 : 1) || a.d - b.d).slice(0, 9);
          const i = await choice('用事の控え', [...L.map(({ m, d }) => ({ label: `${m.kind === 'story' ? '任務' : m.kind === 'gp' ? '計測' : '寄り道'}　${m.title}`, sub: `${m.giver || ''}　${Math.round(d / 10) * 10}m` })), { label: 'しまう' }]); if (i < 0 || i >= L.length) return;
          game.ui?.setWaypoint?.(L[i].m.pos); toast(`「${L[i].m.title}」に印をつけた`, 'goal'); }) },
        { icon: 'horse', label: '馬券の電話投票', sub: tele ? '結果待ち' : openRace() ? '現地に行かなくても負けられる' : '受付は9時から17時', enabled: !tele && openRace() && (E?.yen ?? 0) >= 100, run: () => task(async () => {
          const B = new MINIS.horserace(game, api), od = B.odds(); const i = await choice('電話投票　単勝', [...B.H.map((h, k) => ({ label: `${k + 1}番　${h.name}　${od[k].odds.toFixed(1)}倍`, sub: h.note })), { label: '電話を切る' }]); if (i < 0 || i >= B.H.length) return;
          const S = [100, ...D.race.stakes].filter((s) => s <= E.yen); const j = await choice(`${B.H[i].name}に、いくら`, [...S.map((s) => ({ label: yenText(s), cost: s })), { label: 'やめておく' }]); if (j < 0 || j >= S.length || !E.spend(S[j], 'bet')) return; E.stats.bets++;
          const r = runRace(B.H, B.L, B.rng); tele = { t: 24, i, k: 0, stake: S[j], odds: od[i].odds, name: B.H[i].name, place: r.R[i].place || B.H.length, win: r.R.find((x) => x.place === 1)?.h.name || '' }; say(`${B.H[i].name}に${yenText(S[j])}。受けつけました。[[がんばって]]。`, '投票係', 3.2); }) },
        { icon: 'star', label: '今日の運勢', sub: api.state?.play?.luckDay === day() ? 'もう引いた' : '一日一回。百円', enabled: api.state?.play?.luckDay !== day() && (E?.yen ?? 0) >= 100, run: () => { if (!E.spend(100, 'luck')) return; const S = api.state; S.play.luckDay = day(); const L = LUCK[(day() * 5 + (E.stats.lucks = (E.stats.lucks || 0) + 1) * 3) % LUCK.length]; if (L[2]) E.heal?.(L[2], L[2]); game.audio?.play?.('confirm'); game.ui?.bigText?.(L[0]); say(L[1], '占い係', 4.6); } },
      ];
    },
    update(dt) {
      if (!tele || game.state !== 'play') return; tele.t -= dt; const T = tele;
      if (T.k === 0 && T.t < 16) { T.k = 1; if (!M?.active) say(`各馬いっせいに走りだしました。[[${T.name}]]は、起きています。`, '場内放送', 3.4); }
      else if (T.t <= 0) { tele = null; if (T.place === 1) { const y = Math.floor(T.stake * T.odds / 10) * 10; E.add(y, 'bet'); E.stats.betsWon++; E.stats.betPaid += y; say(`[[${T.name}]]が一着。${yenText(y)}、振り込みました。`, '場内放送', 4); } else say(`一着は${T.win}。${T.name}は${T.place}着。[[立派に走りました]]。`, '場内放送', 4); }
    },
  };
}
