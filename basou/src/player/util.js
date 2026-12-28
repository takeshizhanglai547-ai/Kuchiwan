// 操作担当の共通小物。毎フレームnewしないためのスクラッチと、世界APIが無い時の平地フォールバック。
import * as THREE from 'three';
import { nearestOnLine } from '../world/geom.js';
export const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
export const UP = new V3(0, 1, 0);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** 指数追従。lambda大きいほど速い */
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
export const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const dampAngle = (a, b, lambda, dt) => a + wrap(b - a) * (1 - Math.exp(-lambda * dt));
export const turnToward = (a, b, max) => a + clamp(wrap(b - a), -max, max);
export const approach = (a, b, max) => (a < b ? Math.min(b, a + max) : Math.max(b, a - max));
export const fwdOf = (h, out) => out.set(Math.sin(h), 0, Math.cos(h));
export const rightOf = (h, out) => out.set(-Math.cos(h), 0, Math.sin(h));
export const headingOf = (x, z) => Math.atan2(x, z);
export const heightAt = (game, x, z) => { const h = game.world?.heightAt?.(x, z); return Number.isFinite(h) ? h : 0; };
/** 路面の絵は高さ場より数cm上にある(world/roads.js の lift と同じ式)。道の外は0。点の近くで何度も呼ぶ側は0.4mごとに呼べば足りる */
let _rl = null, _rs = null;
export function roadLift(game, x, z) {
  const W = game.data?.world?.roads; if (!W) return 0; if (_rs !== W) { _rs = W; _rl = [...W].sort((a, b) => a.width - b.width); }
  let y = 0; for (let i = 0; i < _rl.length; i++) if (nearestOnLine(_rl[i].pts, x, z).d < _rl[i].width / 2) y = 0.03 + i * 0.0012; return y;
}
export const surfaceAt = (game, x, z) => game.world?.surfaceAt?.(x, z) || 'asphalt';
export const waterAt = (game, x, z) => { const h = game.world?.waterHeightAt?.(x, z); return Number.isFinite(h) ? h : null; };
/** 足元の床(建物内・橋の上も含む)。上から下へ1本 */
const _o = new V3(), _d = new V3(0, -1, 0);
export function floorAt(game, x, y, z, up = 1.2, down = 6) {
  _o.set(x, y + up, z); const h = game.physics?.raycast(_o, _d, up + down, { groups: game.physics.G.RAY_WORLD });
  return h ? h.point.y : heightAt(game, x, z);
}
/** 鉛直円柱近似で人をレイ判定。{actor,dist}。out使い回し */
export function rayActors(game, o, d, max, except, out, grow = 0) {
  out.actor = null; out.dist = max; const l = game.actors?.list || [];
  for (let i = 0; i < l.length; i++) {
    const a = l[i]; if (a === except || a.kind === 'vehicle' || a.kind === 'prop' || a.inVehicle || a.hidden) continue;
    const dx = a.pos.x - o.x, dz = a.pos.z - o.z, r = a.radius + grow, hh = d.x * d.x + d.z * d.z; if (hh < 1e-6) continue;
    const t = (dx * d.x + dz * d.z) / hh; if (t < 0 || t > out.dist + r) continue;
    const ex = dx - d.x * t, ez = dz - d.z * t; if (ex * ex + ez * ez > r * r) continue;
    const y = o.y + d.y * t, top = a.pos.y + (a.down ? 0.5 : a.height) + grow; if (y < a.pos.y - grow || y > top) continue;
    const near = Math.max(0, t - r * 0.7); if (near < out.dist) { out.dist = near; out.actor = a; }
  }
  return out.actor ? out : null;
}
