// AI運転: 目標点へ物理操縦。v.setControls を毎tick呼ぶ。steer 正=右
import { wrapAngle } from './nav.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), C = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false, hold: false };
/** 目標点(tx,tz)へ speed(m/s) で。st=状態{back,stuck} */
export function steerTo(v, tx, tz, speed, st, dt, { reverse = true, aggressive = false } = {}) {
  const p = v.actor.pos, h = v.heading, dh = wrapAngle(Math.atan2(tx - p.x, tz - p.z) - h), a = Math.abs(dh), sp = v.speed; C.handbrake = false; C.boost = false; C.hold = false;
  if (speed <= 0.05) { C.throttle = 0; C.brake = 1; C.steer = 0; C.hold = true; v.setControls(C); st.stuck = 0; return; }
  if (Math.abs(sp) < 0.6) st.stuck = (st.stuck || 0) + dt; else st.stuck = Math.max(0, (st.stuck || 0) - dt * 2); if (st.stuck > 1.3 && reverse) { st.stuck = 0; st.back = 1.3; st.nStuck = (st.nStuck || 0) + 1; st.bs = dh > 0 ? 1 : -1; if (st.nStuck % 3 === 0) st.bs *= -1; }
  if (st.back > 0) { st.back -= dt; C.throttle = -0.8; C.brake = 0; C.steer = st.bs || 0; v.setControls(C); return; }
  C.steer = clamp(-dh * (Math.abs(sp) > 14 ? 1.4 : 2.1), -1, 1); const lim = Math.max(Math.min(speed, 2.8), speed * clamp(1.25 - a * (aggressive ? 0.55 : 0.8), 0.22, 1)), e = lim - sp; C.throttle = e > 0 ? clamp(e * 0.5 + 0.2, 0, 1) : 0; C.brake = e < -1.2 ? clamp(-e * 0.18, 0, 1) : 0; if (aggressive && a > 1.1 && sp > 9) C.handbrake = true; v.setControls(C);
}
/** rail走行の目標（毎tick同じ器を書き換える） */
export function railTo(v, st, tx, tz, speed) { const r = st.rail ||= { speed: 0, heading: 0 }, p = v.actor.pos; r.heading = Math.atan2(tx - p.x, tz - p.z); r.speed = speed; if (v.rail !== r) v.setRail(r); }
/** rail→物理。切替直後の速度差を衝突と誤認させない */
export function offRail(v) { if (!v.rail) return; v.setRail(null); v.skipDv = Math.max(v.skipDv || 0, 3); }
