// window.__bs : 自動テスト・撮影用の決定的駆動
import { SHOTS } from './shots.js';
export function installTestApi(game) {
  let free = null; const errs = [];
  const api = {
    ready: true, game,
    shots: () => Object.keys(SHOTS),
    step(n = 1) { for (let i = 0; i < n; i++) game.step(); return api.state(); },
    render() { if (game.systems.get('camera')) game.systems.get('camera').override = free; game.renderFrame(0, 1 / 60); if (free) api._applyFree(); return api.state(); },
    _applyFree() { game.camera.position.set(...free.pos); game.camera.fov = free.fov || 60; game.camera.lookAt(...free.look); game.camera.updateProjectionMatrix(); game.camera.updateMatrixWorld(); },
    /** 固定カメラ。camera系より後に効くよう frame 前後で適用する */
    cam(pos, look, fov = 60) { free = pos ? { pos, look, fov } : null; if (free) api._applyFree(); },
    async setShot(name, o = {}) {
      const s = SHOTS[name]; if (!s) throw new Error('unknown shot ' + name);
      const hour = o.hour ?? s.hour; if (hour != null) game.sky?.setHour(hour);
      const w = o.weather ?? s.weather ?? 'clear'; game.sky?.setWeather(w, 0);
      if (s.setup) await s.setup(game, api);
      if (o.eval) await (0, eval)(`(async(game,bs)=>{${o.eval}})`)(game, api);
      const cam = o.cam ? [o.cam, o.look, o.fov || 60] : s.cam; api.cam(...(cam || [null]));
      api.step(o.steps ?? s.steps ?? 2);
      for (let i = 0; i < 2; i++) api.render();
      return api.state();
    },
    press(a, frames = 2) { game.input.setVirtual(a, 1); api.step(frames); game.input.setVirtual(a, 0); api.step(1); return api.state(); },
    axis(n, v) { game.input.setVirtual(n, v); },
    state() {
      const p = game.player, i = game.renderer.info.render;
      return { state: game.state, t: +game.time.t.toFixed(2), frame: game.time.frame, hour: game.sky?.hour, player: p?.pos ? { pos: p.pos.toArray().map((v) => +v.toFixed(2)), hp: p.hp, stamina: p.stamina, weapon: p.weapon, vehicle: p.vehicle?.type || null } : null,
        yen: game.economy?.yen, wanted: game.wanted?.level, mission: game.missions?.active?.id || null, npcs: game.npcs?.list?.length, vehicles: game.vehicles?.list?.length,
        calls: i.calls, tris: i.triangles, faulted: game.systems.describe().filter((s) => s.faulted).map((s) => s.name), failed: game.systems.failed };
    },
  };
  globalThis.__bs = api;
}
