// 全車種の性能表: node tests/P_rig_tune.mjs
import { makeRig, stepRig, DEFS } from './P_helper.mjs';
const rows = [];
for (const [id, d] of Object.entries(DEFS)) {
  const o = { id }; let s = makeRig(d); const C = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };
  stepRig(s, C, 180); const p0 = s.body.translation(); o.rest = +p0.y.toFixed(3); o.restSpd = +Math.hypot(s.body.linvel().x, s.body.linvel().z).toFixed(4);
  C.throttle = 1; let t = 0, half = null; const top = d.topSpeed / 3.6; for (; t < 60 * 40; t++) { stepRig(s, C, 1); if (half === null && s.rig.speed > top * 0.6) half = t / 60; if (s.rig.speed > top * 0.95) break; } o.t60 = half?.toFixed(1); o.t95 = (t / 60).toFixed(1); o.v = (s.rig.speed * 3.6).toFixed(0);
  const z0 = s.body.translation(); C.throttle = 0; C.brake = 1; C.hold = true; t = 0; while (s.rig.speed > 0.3 && t++ < 900) stepRig(s, C, 1); const z1 = s.body.translation(); o.stop = Math.hypot(z1.x - z0.x, z1.z - z0.z).toFixed(1);
  // 旋回: 40km/hか最高速の6割
  s = makeRig(d); C.brake = 0; C.hold = false; C.throttle = 1; const vt = Math.min(top * 0.6, 11); for (t = 0; t < 1500 && s.rig.speed < vt; t++) stepRig(s, C, 1);
  C.steer = 1; let minUp = 1, ys = 0; for (t = 0; t < 240; t++) { C.throttle = s.rig.speed < vt ? 1 : 0; stepRig(s, C, 1); minUp = Math.min(minUp, s.rig.up.y); if (t > 120) ys += Math.abs(s.rig.yawRate) / 119; } o.turnR = (s.rig.speed / ys).toFixed(1); o.up = minUp.toFixed(2); o.sgn = Math.sign(s.rig.yawRate);
  // 全速+全切り+サイド
  s = makeRig(d); C.steer = 0; C.throttle = 1; for (t = 0; t < 900; t++) stepRig(s, C, 1); C.steer = 1; C.handbrake = true; C.throttle = 0; minUp = 1; let sl = 0; for (t = 0; t < 150; t++) { stepRig(s, C, 1); minUp = Math.min(minUp, s.rig.up.y); sl = Math.max(sl, s.rig.slip); } o.upHB = minUp.toFixed(2); o.slip = sl.toFixed(2); C.handbrake = false; C.steer = 0;
  // 坂 15度
  s = makeRig(d, { slope: 15 }); stepRig(s, C, 90); const h0 = s.body.translation().y; C.throttle = 1; stepRig(s, C, 300); o.climb = (s.body.translation().y - h0).toFixed(1); C.throttle = 0;
  rows.push(o);
}
console.table(rows);
