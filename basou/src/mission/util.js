// 任務系の共通関数。three には依存しない（node:test で動かすため）。
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const hyp = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const yenText = (n) => Math.round(n).toLocaleString('ja-JP') + '円';
export const plain = (s) => String(s ?? '').replace(/\[\[|\]\]/g, '');
/** 字幕の表示秒数（日本語は約9文字/秒＋間） */
export const readSec = (s) => clamp(1.1 + plain(s).length * 0.105, 1.6, 7);

export const poiOf = (game, id) => game.data?.pois?.pois?.find((p) => p.id === id) || null;
export const groundY = (game, x, z) => { const y = game.world?.heightAt?.(x, z); return Number.isFinite(y) ? y : 0; };
export const playerActor = (game) => game.player?.actor || null;
export const playerPos = (game) => game.player?.vehicle?.actor?.pos || game.player?.actor?.pos || game.player?.pos || null;
export const isPlayer = (game, a) => !!a && (a === game.player || a === game.player?.actor || a.kind === 'player' || a === game.player?.vehicle?.actor || a.actor?.kind === 'player');
export const entPos = (e) => e?.actor?.pos || e?.pos || e?.object?.position || null;
export const isDown = (e) => { const a = e?.actor || e; return !e || !!e.down || !!a.down || a.alive === false || (a.maxHp > 0 && a.hp <= 0); };

/** 位置指定 → {x,z,y,heading}。poi/front/side/dx/dz・x/z・ent・'player' を解く。docs/MISSION_DSL.md §2 */
export function resolvePos(game, spec, ents = null) {
  let x = 0, z = 0, h = 0, y = null;
  if (typeof spec === 'string') spec = spec === 'player' ? { player: true } : { poi: spec };
  if (!spec) spec = { player: true };
  if (spec.poi) { const p = poiOf(game, spec.poi); if (p) { x = p.x; z = p.z; h = p.heading || 0; } }
  else if (spec.ent) { const e = ents?.get?.(spec.ent)?.[spec.i || 0]; const p = entPos(e); if (p) { x = p.x; z = p.z; y = p.y; h = e.actor?.heading ?? e.heading ?? 0; } else return null; }
  else if (spec.player) { const p = playerPos(game); if (p) { x = p.x; z = p.z; y = p.y; h = game.player?.heading ?? game.player?.actor?.heading ?? 0; } }
  else { x = spec.x || 0; z = spec.z || 0; }
  const f = spec.front || 0, s = spec.side || 0;
  if (f || s) { x += Math.sin(h) * f + Math.cos(h) * s; z += Math.cos(h) * f - Math.sin(h) * s; y = null; }
  if (spec.dx || spec.dz) { x += spec.dx || 0; z += spec.dz || 0; y = null; }
  if (spec.h != null) h = spec.h; else if (spec.turn != null) h += spec.turn;
  if (spec.y != null) y = spec.y; else if (y == null) y = groundY(game, x, z);
  if (spec.up) y += spec.up;
  return { x, y, z, heading: h };
}

/** 道路に沿った経路。グラフが無ければ直線。 */
export function roadPath(game, ax, az, bx, bz) {
  try { const p = game.world?.roadGraph?.path?.(ax, az, bx, bz); if (p && p.length) return p.map((q) => ({ x: q.x, z: q.z })); } catch { /* 直線で代用 */ }
  return [{ x: ax, z: az }, { x: bx, z: bz }];
}
export function base64Encode(str) { const b = new TextEncoder().encode(str); let s = ''; for (const c of b) s += String.fromCharCode(c); return btoa(s); }
export function base64Decode(b64) { const s = atob(b64), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new TextDecoder().decode(b); }
export function checksum(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
