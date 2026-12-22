// 記録。localStorage（使えなければメモリ）＋持ち出し用の「ふっかつの合言葉」。game.save
import { base64Encode, base64Decode, checksum, playerPos } from './util.js';
export const VERSION = 1, KEY = 'basou.save.v1';
export function pack(o) { const s = JSON.stringify(o); return `BASOU1.${checksum(s)}.${base64Encode(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`; }
export function unpack(code) { const m = /^BASOU1\.([0-9a-z]+)\.([\w-]+)$/.exec(String(code || '').replace(/\s+/g, '')); if (!m) throw new Error('合言葉の形が違います'); let s; try { let b = m[2].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; s = base64Decode(b); } catch { throw new Error('合言葉が読めません'); } if (checksum(s) !== m[1]) throw new Error('合言葉が途中で欠けています'); return JSON.parse(s); }
export default (game) => {
  const mem = {}; let T = 0, bad = false;
  const get = (k) => { try { const v = globalThis.localStorage?.getItem(k); if (v != null) return v; } catch { bad = true; } return mem[k] ?? null; };
  const put = (k, v) => { mem[k] = v; try { globalThis.localStorage.setItem(k, v); return true; } catch { bad = true; return false; } };
  const api = {
    name: 'save', order: 290, get memoryOnly() { return bad; },
    init() { game.save = api; const auto = () => { if (!game.params?.test) api.save('auto'); }; game.events.on('mission:pass', auto); game.events.on('collect', auto); },
    snapshot() { const p = playerPos(game), P = game.player, w = {}; const inv = P?.inventory; if (inv && !Array.isArray(inv)) for (const [k, n] of Object.entries(inv)) w[k] = n === Infinity ? -1 : typeof n === 'number' ? n : -1;
      return { v: VERSION, econ: game.economy.serialize(), miss: game.missions.serialize(), act: game.activities.serialize(), hour: +(game.sky?.hour ?? 9).toFixed(2), day: game.sky?.day ?? 1, weather: game.sky?.weather || 'clear', pos: p ? [+p.x.toFixed(1), +p.z.toFixed(1), +(P?.heading ?? P?.actor?.heading ?? 0).toFixed(2)] : null, hp: P?.actor?.hp ?? 100, weapons: w, mission: game.missions.active?.id || null }; },
    /** 戻り値: 永続化できたか（false でもメモリには残る） */
    save(slot = 'auto') { try { const ok = put(KEY + '.' + slot, JSON.stringify(api.snapshot())); game.events.emit('saved', { slot, ok }); return ok; } catch (e) { console.warn('[save]', e.message); return false; } },
    has(slot = 'auto') { return get(KEY + '.' + slot) != null; },
    info(slot = 'auto') { try { const d = JSON.parse(get(KEY + '.' + slot)); return d ? { yen: d.econ.yen, day: d.day, hour: d.hour, done: d.miss.done.length, playSec: d.econ.stats.playSec } : null; } catch { return null; } },
    load(slot = 'auto') { const s = get(KEY + '.' + slot); if (!s) return false; try { api.apply(JSON.parse(s)); return true; } catch (e) { console.warn('[save] 読めない記録', e.message); return false; } },
    erase(slot = 'auto') { delete mem[KEY + '.' + slot]; try { globalThis.localStorage.removeItem(KEY + '.' + slot); } catch { /* - */ } },
    apply(d) {
      if (!d || d.v !== VERSION || !d.econ || !d.miss) throw new Error('版の違う記録です'); game.missions._kill(); game.wanted?.clear?.(); game.economy.restore(d.econ); game.missions.restore(d.miss); game.activities.restore(d.act);
      if (game.sky) { game.sky.day = Number.isFinite(d.day) ? d.day : 1; game.sky.setHour?.(Number.isFinite(d.hour) ? d.hour : 9); game.sky.setWeather?.(d.weather || 'clear', 0); }
      const P = game.player; if (P) { if (d.pos?.every(Number.isFinite)) { if (P.vehicle) P.vehicle.exit?.(P, { silent: true }); P.teleport?.(d.pos[0], d.pos[1], d.pos[2]); game.cam?.snap?.(d.pos[2]); } for (const [k, n] of Object.entries(d.weapons || {})) if (k !== 'fist') P.giveWeapon?.(k, n < 0 ? Infinity : n); if (P.actor && d.hp > 0) P.actor.hp = d.hp; }
      game.activities.ownCar?.(); game.events.emit('loaded', {});
    },
    exportCode: () => pack(api.snapshot()),
    importCode(code) { try { api.apply(unpack(code)); api.save('auto'); return { ok: true, msg: '続きから始めます' }; } catch (e) { return { ok: false, msg: e.message }; } },
    update(dt) { if (game.params?.test || game.state !== 'play') return; if ((T += dt) > 90 && !game.missions?.active && !game.player?.down) { T = 0; api.save('auto'); } },
  };
  game.save = api; return api;
};
