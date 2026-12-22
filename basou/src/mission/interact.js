// 「E：〜」の操作点。近いもの・優先度の高いものを一つだけ画面に出す。
//   register({id, pos|getPos, radius, label(文字列|関数), enabled(), onUse(), priority, hold(秒), vehicle:'any'|'only'|undefined}) → {remove(), ...}
import { playerPos } from './util.js';
export default (game) => {
  const list = []; let shown = null, holdT = 0, holding = null, coolUntil = 0;
  const label = (i) => (typeof i.label === 'function' ? i.label() : i.label);
  const hide = () => { if (shown !== null) { game.ui?.prompt?.(null); shown = null; } if (holding) { game.ui?.progressBar?.('interact', '', null); holding = null; holdT = 0; } };
  const api = {
    name: 'interact', order: 250, list, current: null,
    init() { game.interact = api; game.events.on('state', ({ to }) => { if (to !== 'play') hide(); }); },
    reset() { hide(); },
    register(o) {
      const it = { radius: 2.2, priority: 0, hold: 0, ...o }; list.push(it);
      it.remove = () => { const i = list.indexOf(it); if (i >= 0) list.splice(i, 1); if (holding === it) { game.ui?.progressBar?.('interact', '', null); holding = null; } if (api.current === it) api.current = null; };
      return it;
    },
    find(id) { return list.find((i) => i.id === id) || null; },
    /** 条件に合う最良の操作点 */
    pick() {
      const p = playerPos(game); if (!p || game.player?.down || game.player?.actor?.down) return null;
      const inV = !!game.player?.vehicle; let best = null, bs = -Infinity;
      for (const i of list) {
        if (inV ? !i.vehicle : i.vehicle === 'only') continue;
        const q = i.getPos ? i.getPos() : i.pos; if (!q) continue;
        const dx = q.x - p.x, dz = q.z - p.z, dy = (q.y ?? p.y) - p.y, r = i.radius + (inV ? 1.6 : 0);
        const d2 = dx * dx + dz * dz; if (d2 > r * r || Math.abs(dy) > 3.2) continue;
        if (i.enabled && !i.enabled()) continue;
        const s = i.priority * 100 - d2; if (s > bs) { bs = s; best = i; }
      }
      return best;
    },
    /** 直接使う（テスト・UI用）。距離と条件は確認する。 */
    use(it = api.pick()) {
      if (!it) return false; coolUntil = game.time.t + 0.35;
      game.events.emit('interact', { id: it.id }); it.onUse?.(it); return true;
    },
    update(dt) {
      if (game.state !== 'play' || api.suspended) { hide(); api.current = null; return; }
      const it = api.pick(); api.current = it;
      if (!it) { hide(); return; }
      const l = label(it); if (shown !== l) { game.ui?.prompt?.('E', l); shown = l; }
      const inp = game.input; if (!inp || game.time.t < coolUntil) return;
      if (it.hold > 0) {
        if (inp.down('interact')) {
          if (holding !== it) { holding = it; holdT = 0; }
          holdT += dt; game.ui?.progressBar?.('interact', it.holdLabel || l, Math.min(1, holdT / it.hold));
          if (holdT >= it.hold) { holding = null; holdT = 0; game.ui?.progressBar?.('interact', '', null); api.use(it); }
        } else if (holding) { holding = null; holdT = 0; game.ui?.progressBar?.('interact', '', null); }
      } else if (inp.pressed('interact')) api.use(it);
    },
  };
  game.interact = api;
  return api;
};
