// 三人称カメラ。game.cam {yaw(水平向き=前方(sin,0,cos)), pitch, shake(amt,sec), kick(n), snap(h), aimRay(o,d), aimDir(o), setCinematic({pos,look,fov,cut}|null), lookBehind}
import * as THREE from 'three';
import { clamp, damp, dampAngle, wrap, fwdOf, rightOf, heightAt } from './util.js';
const V = THREE.Vector3; const _a = new V(), _b = new V(), _c = new V(), _r = new V(), _look = { x: 0, y: 0 }, ID = { x: 0, y: 0, z: 0, w: 1 };
export default (game) => {
  const piv = new V(), pivP = new V(), S = { dist: 3, distP: 3, sh: 0.4, shP: 0.4, fov: 60, fovP: 60, h: 1.4 }; let snapT = 0, snapY = 0, snapP = 0, boom = 3, idle = 9, trauma = 0, shT = 0, shD = 1, kick = 0, kickY = 0, cine = null, cineK = 0, t = 0, ball = null, first = true, lookB = 0, air = 0, roll = 0, bodyVel = new V(), cPos = new V(), cLook = new V();
  const nz = (x) => { const i = Math.floor(x), f = x - i, h = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }; const u = f * f * (3 - 2 * f); return h(i) * (1 - u) + h(i + 1) * u; };
  const api = {
    name: 'camera', order: 500, yaw: 0, pitch: -0.14, override: null, lookBehind: false, mode: 'foot',
    init() { game.cam = api; ball = new game.physics.R.Ball(0.17); },
    reset() { first = true; cine = null; trauma = 0; boom = 3; },
    snap(h) { if (h != null) api.yaw = h; api.pitch = -0.14; first = true; idle = 9; },
    shake(a = 0.3, sec = 0.3) { const k = game.settings.shake ?? 1; a *= k; if (a >= trauma * shT / shD) { trauma = a; shT = shD = sec; } }, kick(n) { kick += n * 0.012; kickY += n * 0.004 * nz(t * 31); },
    aimRay(o, d) { o.copy(game.camera.position); if (api.override || cine) { fwdOf(api.yaw, d); return; } api.aimDir(d); pivotNow(1, _c); boomPos(_c, api.yaw, api.pitch, S.dist, S.sh, o); },
    aimDir(d) { const cp = Math.cos(api.pitch); return d.set(Math.sin(api.yaw) * cp, Math.sin(api.pitch), Math.cos(api.yaw) * cp); },
    setCinematic(c) { if (!c) { if (cine) { cine = null; first = true; } return; } cine = c; if (c.cut || cineK === 0) { cPos.copy(c.pos); cLook.copy(c.look); } cineK = 1; },
    /** 構えた瞬間の照準補助: 構え位置から見て点 q が中央に来る向きへ 0.15秒ほどで寄せる */
    aimAt(q) { let y = api.yaw, k = api.pitch; for (let i = 0; i < 5; i++) { boomPos(piv, y, k, 1.45, 0.46, _a); _b.copy(q).sub(_a); const l = _b.length() || 1; y = Math.atan2(_b.x, _b.z); k = Math.asin(clamp(_b.y / l, -1, 1)); } snapY = y; snapP = k; snapT = 0.16; },
    lateUpdate, frame,
  };
  const pivotNow = (al, o) => o.lerpVectors(pivP, piv, al);
  function boomPos(p, yaw, pitch, dist, sh, o) { const cp = Math.cos(pitch); rightOf(yaw, _r); o.set(p.x + _r.x * sh - Math.sin(yaw) * cp * dist, p.y - Math.sin(pitch) * dist, p.z + _r.z * sh - Math.cos(yaw) * cp * dist); return o; }
  function lateUpdate(dt) {
    const p = game.player; if (!p?.actor) return; const v = p.vehicle, a = p.actor; pivP.copy(piv); if (snapT > 0) { snapT -= dt; api.yaw = dampAngle(api.yaw, snapY, 24, dt); api.pitch = damp(api.pitch, snapP, 24, dt); if (idle < dt * 2) snapT = 0; } S.distP = S.dist; S.shP = S.sh; S.fovP = S.fov; idle += dt; let tx, ty, tz, D, sh, fov, k = 14; const low = p.mode === 'ragdoll' || p.mode === 'ko', port = game.camera.aspect < 0.9 ? 1.25 : 1;
    if (v) {
      const c = v.def.camera, sp = Math.abs(v.speed), q = clamp(sp / 32, 0, 1); tx = v.cur.p.x; ty = v.cur.p.y + c.height * 0.78; tz = v.cur.p.z; D = c.dist * (1 + q * 0.16) + (v.boosting ? 0.7 : 0); sh = 0; fov = c.fov + q * 15 + (v.boosting ? 9 : 0); k = 22; api.mode = 'vehicle';
      if (idle > 0.9 && !api.lookBehind) { const vel = v.actor.vel; let h = v.heading; if (sp > 3 && v.speed > 0) h = Math.atan2(vel.x, vel.z) * 1; const hh = v.speed < -1.5 ? v.heading : v.heading + clamp(wrap(h - v.heading), -0.7, 0.7) * 0.7; const rate = clamp((idle - 0.9) * 3, 0, 1) * (1.2 + sp * 0.16); if (sp > 0.6) { api.yaw = dampAngle(api.yaw, hh, Math.min(5.5, rate), dt); api.pitch = damp(api.pitch, -0.17 + clamp(v.rig?.fwd?.y || 0, -0.35, 0.35) * 0.45, 1.6, dt); } }
      roll = damp(roll, clamp(-(v.rig?.lat || 0) * 0.0022, -0.035, 0.035) * (v.def.style === 'bike' ? 2 : 1), 5, dt);
    } else {
      api.mode = 'foot'; tx = a.pos.x; tz = a.pos.z; ty = a.pos.y + (low ? 0.55 : a.height * 0.93 - (p.crouching ? 0.42 : 0)); const sp = p.speed; roll = damp(roll, 0, 6, dt);
      if (p.aiming) { D = 1.45; sh = 0.46; fov = 44; k = 24; } else if (low) { D = 3.7; sh = 0; fov = 58; k = 7; } else { const r = clamp((sp - 3.5) / 5, 0, 1); D = 2.75 + r * 0.55; sh = 0.44 - r * 0.14; fov = 58 + r * 13; const auto = sp > 1 && idle > 2.2 && !game.isTouch; if (auto) api.yaw += clamp(wrap(a.heading - api.yaw), -0.8, 0.8) * 0.35 * dt * (Math.abs(wrap(a.heading - api.yaw)) < 2.2 ? 1 : 0); }
      if (game.isTouch && sp > 1.2 && idle > 0.7 && !p.aiming) { const d = wrap(a.heading - api.yaw); if (Math.abs(d) < 2.4) api.yaw += d * Math.min(1, 1.5 * dt); }
      if (game.world?.isIndoors?.(a.pos)) { D = Math.min(D, 2.1); }
    }
    D *= port; if (first) { piv.set(tx, ty, tz); pivP.copy(piv); S.dist = S.distP = D; S.sh = S.shP = sh; S.fov = S.fovP = fov; boom = D; first = false; }
    else { piv.x = damp(piv.x, tx, k * 1.6, dt); piv.z = damp(piv.z, tz, k * 1.6, dt); piv.y = damp(piv.y, ty, p.vehicle ? 13 : p.mode === 'mantle' ? 9 : 15, dt); if (Math.abs(piv.x - tx) + Math.abs(piv.z - tz) > 25) { first = true; } S.dist = damp(S.dist, D, 5.5, dt); S.sh = damp(S.sh, sh, 9, dt); S.fov = damp(S.fov, fov, p.aiming || S.fov < 50 ? 13 : 3.6, dt); }
    if (game.params.test && boom < S.dist) boom = S.dist;   // 撮影時は描画回数が少ないので伸縮を待たない
    if (shT > 0) shT -= dt > 1e-4 ? Math.max(dt, 1 / 120) : 1 / 60;
  }
  function frame(al, dt) {
    if (api.override) return; t += dt; const cam = game.camera, p = game.player; if (cine) { const k = 1 - Math.exp(-12 * dt); cPos.lerp(cine.pos, k); cLook.lerp(cine.look, k); cam.position.copy(cPos); cam.lookAt(cLook); setFov(cine.fov || 45); return; } cineK = 0; if (!p?.actor) return;
    const I = game.input, active = game.state === 'play' && p.control; api.lookBehind = active && !!p.vehicle && I.down('camera');
    if (active) { I.consumeLook(_look, dt); const z = p.aiming ? 0.52 : 1; if (Math.abs(_look.x) + Math.abs(_look.y) > 0.0006) { idle = 0; api.yaw = wrap(api.yaw - _look.x * z); api.pitch -= _look.y * z; } } else if (I) { I.lookDX = I.lookDY = 0; }
    if (game.state === 'title') { return; } api.pitch = clamp(api.pitch, -1.15, 0.62);
    kick = damp(kick, 0, 9, dt); kickY = damp(kickY, 0, 9, dt); lookB = api.lookBehind ? 1 : 0; const yaw = api.yaw + kickY + (lookB ? Math.PI + wrap((p.vehicle?.heading ?? api.yaw) - api.yaw) : 0), pitch = clamp(api.pitch + kick, -1.2, 0.8); const D = S.distP + (S.dist - S.distP) * al, sh = S.shP + (S.sh - S.shP) * al; pivotNow(al, _c);
    // 上を向くと近寄る（地面めり込み防止）
    const Dv = D * (pitch > 0 ? 1 - pitch * 0.55 : 1); boomPos(_c, yaw, pitch, Dv, sh, _b); let d = Dv; const Ph = game.physics, L = _a.copy(_b).sub(_c).length();
    if (Ph?.world && L > 0.01) { _a.multiplyScalar(1 / L); const h = Ph.world.castShape(_c, ID, _a, ball, 0.02, L, true, Ph.R.QueryFilterFlags.EXCLUDE_SENSORS, Ph.G.RAY_SOLID, undefined, p.vehicle?.body || p.body, (c) => { const u = Ph.userData(c); if (u?.noCamera || u?.tag === 'player') return false; const b = c.parent(); return !(b && b.isDynamic() && !u?.vehicle); }); if (h) d = Math.max(0.35, h.time_of_impact ?? h.timeOfImpact ?? L); else d = L; if (d < boom) boom = damp(boom, d, 45, dt); else boom = damp(boom, d, 5, dt); boom = Math.min(boom, L); if (dt > 0 && boom > d + 0.25) boom = d + 0.05; cam.position.copy(_c).addScaledVector(_a, boom); } else cam.position.copy(_b);
    const gy = heightAt(game, cam.position.x, cam.position.z) + 0.22; if (game.world?.heightAt && cam.position.y < gy && !game.world.isIndoors?.(cam.position)) cam.position.y = gy;
    const cp = Math.cos(pitch); _a.set(cam.position.x + Math.sin(yaw) * cp, cam.position.y + Math.sin(pitch), cam.position.z + Math.cos(yaw) * cp); cam.up.set(0, 1, 0); cam.lookAt(_a); let rz = roll;
    const sp = p.vehicle ? Math.abs(p.vehicle.speed) : 0; const amb = clamp((sp - 18) / 60, 0, 0.09) + (p.sprinting ? 0.012 : 0); const s = Math.max(0, shT) / shD * trauma, m = s * s * 0.06 + s * 0.022 + amb * 0.045; if (m > 0) { const T = t * (p.sprinting && !p.vehicle ? 9 : 24); cam.rotateX(nz(T) * m); cam.rotateY(nz(T + 71) * m); rz += nz(T + 133) * m * 1.2; cam.position.y += nz(T + 17) * m * 0.6; }
    if (rz) cam.rotateZ(rz); setFov(S.fovP + (S.fov - S.fovP) * al);
    // 近すぎる時は本人を隠す
    const ch = p.character?.root; if (ch && !p.vehicle) ch.visible = boom > 0.55;
  }
  function setFov(f) { const c = game.camera; const g = c.aspect < 1 ? f * 1.12 : f; if (Math.abs(c.fov - g) > 0.02) { c.fov = g; c.updateProjectionMatrix(); } }
  void air; void bodyVel; game.cam = api; return api;
};
