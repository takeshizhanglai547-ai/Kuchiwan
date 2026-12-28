// 自前レイキャスト車両力学（Rapierの剛体に速度を書き戻す）。three/DOM非依存に近く、nodeで単体テスト可。
// 規約: body原点=接地中心、前方=ローカル+Z、steer>0 で右折（heading が減る向き）。
import { clamp, approach } from './util.js';
export const SURFACE = {   // mu=摩擦, drag=走行抵抗[1/s], bump=路面の揺れ
  asphalt: { mu: 1.0, drag: 0, bump: 0 }, floor: { mu: 0.9, drag: 0, bump: 0 }, gravel: { mu: 0.62, drag: 0.05, bump: 0.5 }, dirt: { mu: 0.68, drag: 0.05, bump: 0.45 },
  concrete: { mu: 1.0, drag: 0, bump: 0 }, yard: { mu: 0.75, drag: 0.03, bump: 0.25 }, track: { mu: 0.72, drag: 0.04, bump: 0.35 }, ballast: { mu: 0.6, drag: 0.15, bump: 0.8 }, forest: { mu: 0.56, drag: 0.22, bump: 0.6 }, mud: { mu: 0.42, drag: 0.5, bump: 0.5 },
  grass: { mu: 0.58, drag: 0.16, bump: 0.4 }, field: { mu: 0.55, drag: 0.42, bump: 0.8 }, paddy: { mu: 0.45, drag: 1.0, bump: 0.5 }, water: { mu: 0.35, drag: 1.4, bump: 0 }, rock: { mu: 0.8, drag: 0.05, bump: 0.7 },
};
const vec = () => ({ x: 0, y: 0, z: 0 });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const set = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
const cross = (a, b, o) => set(o, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const rot = (q, v, o) => { const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x); return set(o, v.x + q.w * tx + q.y * tz - q.z * ty, v.y + q.w * ty + q.z * tx - q.x * tz, v.z + q.w * tz + q.x * ty - q.y * tx); };

export class Rig {
  /** env: {raycast(o,d,max)->{dist,point,normal}|null, surfaceAt(x,z), wet():0..1} */
  constructor(body, def, env) {
    this.body = body; this.def = def; this.env = env;
    const m = this.mass = def.mass, [w, h, l] = def.dims, ws = def.wheels, n = 4;
    this.com = { x: 0, y: def.comY ?? h * 0.28, z: def.comZ ?? 0 };
    const k = m / 12, s = def.inertia ?? 1.15; this.I = { x: k * (h * h + l * l) * s, y: k * (w * w + l * l) * s, z: k * (w * w + h * h) * s * 1.2 };
    this.Iinv = { x: 1 / this.I.x, y: 1 / this.I.y, z: 1 / this.I.z };
    this.sag = def.sag ?? 0.09; this.k = m * 9.81 / n / this.sag; this.c = 2 * (def.damping ?? 0.5) * Math.sqrt(this.k * m / n);
    this.wheels = [];
    const hx = ws.track / 2, zf = ws.zf ?? ws.base / 2, zr = ws.zr ?? -ws.base / 2, bike = def.style !== 'car';
    for (let i = 0; i < 4; i++) {
      const front = i < 2, r = front ? ws.radius : (ws.radiusR ?? ws.radius);
      this.wheels.push({ x: (i % 2 ? -1 : 1) * (bike ? Math.max(0.16, hx) : hx), z: front ? zf : zr, r, top: r + 0.28, front, driven: ws.drive === 'all' || (ws.drive === 'front') === front,
        ground: false, comp: 0, load: 0, spin: 0, slip: 0, vf: 0, vs: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0, y: 0, surf: 'asphalt', body: null });
    }
    this.base = zf - zr; this.steer = 0; this.speed = 0; this.grounded = 0; this.slip = 0; this.airTime = 0; this.surf = 'asphalt'; this.yawRate = 0; this.lat = 0; this.engine = 0; this.up = { x: 0, y: 1, z: 0 }; this.fwd = { x: 0, y: 0, z: 1 }; this.left = { x: 1, y: 0, z: 0 };
    this.t = 0;
  }
  applyMass() { this.body.setAdditionalMassProperties(this.mass, this.com, this.I, { x: 0, y: 0, z: 0, w: 1 }, true); }
  _impulse(jx, jy, jz, r) {   // COMからのr に力積
    const v = this._v, w = this._w, im = 1 / this.mass; v.x += jx * im; v.y += jy * im; v.z += jz * im;
    set(T1, jx, jy, jz); cross(r, T1, T2); this._iinv(T2, T3); w.x += T3.x; w.y += T3.y; w.z += T3.z;
  }
  _iinv(a, o) { const q = this._q; CQ.x = -q.x; CQ.y = -q.y; CQ.z = -q.z; CQ.w = q.w; rot(CQ, a, o); o.x *= this.Iinv.x; o.y *= this.Iinv.y; o.z *= this.Iinv.z; return rot(q, o, o); }
  _effMass(r, n) { cross(r, n, T1); this._iinv(T1, T2); return 1 / (1 / this.mass + dot(T1, T2)); }

  step(dt, c, mods = NOMOD) {
    if (dt < 1e-5) return; const b = this.body, d = this.def; this.t += dt;
    const p = b.translation(), q = this._q = b.rotation(), v = this._v = b.linvel(), w = this._w = b.angvel();
    const up = rot(q, { x: 0, y: 1, z: 0 }, this.up), fwd = rot(q, { x: 0, y: 0, z: 1 }, this.fwd), left = rot(q, { x: 1, y: 0, z: 0 }, this.left);
    const com = rot(q, this.com, COM); com.x += p.x; com.y += p.y; com.z += p.z;
    const spd = this.speed = dot(v, fwd), a = Math.abs(spd), direct = d.style === 'horse' || d.tank;
    // --- 舵: 曲がり切れない角度までは切らない（ハンドブレーキ中は深く切れる）
    const smax = (d.steer.max * Math.PI) / 180, grip = d.grip * (mods.grip ?? 1);
    const lim = Math.min(smax, Math.atan(this.base * grip * 9.81 * (c.handbrake ? 2.4 : d.steer.margin ?? 1.25) / Math.max(4, spd * spd)));
    this.steer = approach(this.steer, clamp(c.steer, -1, 1) * lim, (d.steer.rate ?? 3.2) * dt);
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer);
    // --- 駆動
    const top = (d.topSpeed * (c.boost && d.boost ? d.boost.top : 1) * (mods.top ?? 1)) / 3.6, rev = (d.topReverse ?? 12) / 3.6;
    let drive = 0, brake = c.brake > 0 ? c.brake : 0;
    const fmax = this.mass * d.accel * (c.boost && d.boost ? d.boost.accel : 1), P = d.enginePower * 1000 * (c.boost && d.boost ? d.boost.accel : 1);
    if (c.throttle > 0) { if (spd < -0.6) brake = Math.max(brake, c.throttle); else drive = c.throttle * Math.min(fmax, P / Math.max(1, a)) * clamp((top - spd) / Math.max(0.6, top * 0.07), 0, 1); }
    if (c.throttle < 0) { if (spd > 0.6) brake = Math.max(brake, -c.throttle); else drive = c.throttle * fmax * 0.6 * clamp((rev + spd) / 0.7, 0, 1); }
    if (c.brake > 0 && spd < 0.6 && !(c.throttle > 0) && !c.hold) { drive = -c.brake * fmax * 0.6 * clamp((rev + spd) / 0.7, 0, 1); brake = 0; }
    if (mods.dead) { drive = 0; if (mods.park) brake = 1; }
    this.engine = drive / Math.max(1, fmax);
    let ndr = 0; for (const wh of this.wheels) if (wh.driven && wh.ground) ndr++;
    // --- 車輪
    let ng = 0, slip = 0, surf = this.surf, dragS = 0, bump = 0; const hr = (this.com.y) * (1 - (d.rollInfluence ?? 0.35));
    set(DN, -up.x, -up.y, -up.z);
    for (let i = 0; i < 4; i++) {
      const wh = this.wheels[i];
      set(T1, wh.x, wh.top, wh.z); rot(q, T1, O); O.x += p.x; O.y += p.y; O.z += p.z;
      const L0 = wh.top + this.sag, h = this.env.raycast(O, DN, L0 + 0.05);
      if (!h || dot(h.normal, up) < 0.25) { wh.ground = false; wh.body = null; wh.load = 0; wh.slip *= 0.8; wh.comp = Math.max(0, wh.comp - dt * 1.5); wh.y = -this.sag; wh.spin += (wh.driven && drive ? drive / fmax * 30 : wh.vf / wh.r) * dt; continue; }
      let comp = L0 - h.dist; const n = N, pt = PT; set(n, h.normal.x, h.normal.y, h.normal.z); set(pt, h.point.x, h.point.y, h.point.z);
      wh.body = h.body; wh.ground = true; ng++;
      surf = this.env.surfaceAt(pt.x, pt.z); const S = SURFACE[surf] || SURFACE.asphalt; wh.surf = surf; dragS += S.drag; bump += S.bump;
      if (S.bump && a > 1) comp += S.bump * 0.02 * Math.sin((pt.x * 3.1 + pt.z * 2.3) + i * 2.1) * Math.min(1, a / 6);
      comp = Math.max(0, comp); wh.comp = comp; wh.y = comp - this.sag; const r = set(RR, pt.x - com.x, pt.y - com.y, pt.z - com.z);
      cross(w, r, VP); VP.x += v.x; VP.y += v.y; VP.z += v.z;
      if (h.body && h.body.isDynamic?.()) { const bv = h.body.linvel(); VP.x -= bv.x; VP.y -= bv.y; VP.z -= bv.z; }
      const vn = dot(VP, n); let F = this.k * comp - this.c * vn * (vn > 0 ? 1.25 : 0.9); if (comp > this.sag * 2.4) F += this.k * 3 * (comp - this.sag * 2.4);
      const Fst = this.mass * 9.81 / 4; F = clamp(F, 0, Fst * 5.5); wh.load = F; this._impulse(n.x * F * dt, n.y * F * dt, n.z * F * dt, r);
      // タイヤ: 前後/左右の力積をクーロン円で制限
      const st = d.steer.rear ? !wh.front : wh.front, ss = st ? (wh.front ? -sn : sn) : 0, cc = st ? cs : 1;
      const df = set(DF, fwd.x * cc + left.x * ss, fwd.y * cc + left.y * ss, fwd.z * cc + left.z * ss); const dn = dot(df, n); df.x -= n.x * dn; df.y -= n.y * dn; df.z -= n.z * dn; const il = 1 / Math.max(1e-4, Math.sqrt(dot(df, df))); df.x *= il; df.y *= il; df.z *= il;
      cross(n, df, DS);
      cross(w, r, VP); VP.x += v.x; VP.y += v.y; VP.z += v.z;
      if (h.body && h.body.isDynamic?.()) { const bv = h.body.linvel(); VP.x -= bv.x; VP.y -= bv.y; VP.z -= bv.z; }
      const vf = dot(VP, df), vs = dot(VP, DS); wh.vf = vf; wh.vs = vs; wh.px = pt.x; wh.py = pt.y; wh.pz = pt.z; wh.nx = n.x; wh.ny = n.y; wh.nz = n.z;
      if (direct) { wh.spin += vf / wh.r * dt; continue; }
      const off = d.offroad ?? 0; let mu = grip * (S.mu + (1 - S.mu) * off); mu *= 1 - 0.22 * (this.env.wet?.() || 0);
      const hb = c.handbrake && !wh.front; if (hb) mu *= d.driftGrip ?? 0.55; if (!wh.front) mu *= d.rearGrip ?? 1;
      const maxJ = mu * F * dt;
      const jS = -vs * this._effMass(r, DS) * 0.55; let jF = 0;
      if (wh.driven && drive && ndr) jF += drive / ndr * dt;
      const br = Math.max(brake * (d.brake ?? 0.9), hb ? 0.6 : 0, (c.throttle || c.brake) && !mods.dead ? 0 : (d.coast ?? 0.05));
      if (br > 0) { const mJ = Math.abs(vf) * this._effMass(r, df) * 0.5; jF -= Math.sign(vf) * Math.min(mJ, br * F * 1.05 * dt); }
      let jf = jF, js = jS; const L = Math.hypot(jf, js); let sl = 0;
      if (L > maxJ && L > 1e-9) { sl = 1 - maxJ / L; const k2 = maxJ * (1 - 0.12 * Math.min(1, sl * 1.5)) / L; jf *= k2; js *= k2; }
      const locked = hb || (br > 0.8 && a > 2 && sl > 0.02); wh.slip = Math.max(Math.abs(vs) > 1.3 ? Math.min(1, (Math.abs(vs) - 1.3) / 4 + sl * 0.4) : 0, locked && a > 3 ? 0.8 : 0, wh.driven && sl > 0.15 && Math.abs(drive) > 0 && a < 7 && jF * jF > jS * jS ? 0.7 : 0);
      slip = Math.max(slip, wh.slip);
      r.x += up.x * hr; r.y += up.y * hr; r.z += up.z * hr;
      this._impulse(df.x * jf + DS.x * js, df.y * jf + DS.y * js, df.z * jf + DS.z * js, r);
      wh.spin += (hb && a > 1 ? 0 : (vf + (jF > maxJ ? 6 : 0)) / wh.r) * dt;
    }
    this.slip = slip; this.surf = surf; this.grounded = ng; this.airTime = ng ? 0 : this.airTime + dt;
    const g = ng / 4;
    if (direct && ng) {   // 馬・履帯: 重心で横滑りを消し、向きは直接回す
      const S = SURFACE[surf] || SURFACE.asphalt, mu = grip * (S.mu + (1 - S.mu) * (d.offroad ?? 0.6)); const maxA = mu * 9.81 * g * dt;
      const vs = dot(v, left); const js = clamp(-vs * 0.35, -maxA, maxA); v.x += left.x * js; v.y += left.y * js; v.z += left.z * js;
      let jf = drive / this.mass * dt; const br = Math.max(brake * (d.brake ?? 0.9), c.throttle || c.brake ? 0 : (d.coast ?? 0.12), c.handbrake && !d.jump ? 0.9 : 0); if (br) jf -= Math.sign(spd) * Math.min(Math.abs(spd) * 0.6, br * 9.81 * dt);
      jf = clamp(jf, -maxA, maxA); v.x += fwd.x * jf; v.y += fwd.y * jf; v.z += fwd.z * jf;
      const tr = -clamp(c.steer, -1, 1) * (d.steer.turnRate ?? 1.6) / (1 + a / (d.steer.turnFall ?? 14)) * (spd < -0.5 && !d.tank ? -1 : 1);
      const wy = dot(w, up), dw = (tr - wy) * Math.min(1, 9 * dt); w.x += up.x * dw; w.y += up.y * dw; w.z += up.z * dw;
    }
    // --- 抵抗
    const dq = (d.dragC ?? 0.0006) * a; const res = 1 - Math.min(0.5, (dq + (ng ? dragS / ng * (1 - (d.offroad ?? 0)) : 0)) * dt); v.x *= res; v.z *= res;
    // --- 姿勢補助
    if (d.style !== 'car' && !mods.fallen) {   // 二輪・馬: ロールだけ起こす
      const rk = d.style === 'horse' ? 90 : 120, err = left.y, wr = dot(w, fwd), k2 = (-err * rk - wr * 17) * dt; w.x += fwd.x * k2; w.y += fwd.y * k2; w.z += fwd.z * k2;
      if (!ng || (d.style === 'horse' && Math.abs(fwd.y) > 0.6)) { const wp = dot(w, left), kp = (fwd.y * 14 - wp * 5) * dt; w.x += left.x * kp; w.y += left.y * kp; w.z += left.z * kp; }
    } else if (!ng && up.y > 0.2) { const dm = Math.exp(-1.6 * dt); w.x *= dm; w.y *= dm; w.z *= dm; cross(up, { x: 0, y: 1, z: 0 }, T1); w.x += T1.x * 2.5 * dt; w.z += T1.z * 2.5 * dt; }
    this.yawRate = dot(w, up); this.lat = this.yawRate * spd;
    const wm = 7; const wl = Math.sqrt(dot(w, w)); if (wl > wm) { w.x *= wm / wl; w.y *= wm / wl; w.z *= wm / wl; }
    b.setLinvel(v, true); b.setAngvel(w, true);
  }
}
const NOMOD = {}, T1 = vec(), T2 = vec(), T3 = vec(), COM = vec(), O = vec(), DN = vec(), N = vec(), PT = vec(), RR = vec(), VP = vec(), DF = vec(), DS = vec(), CQ = { x: 0, y: 0, z: 0, w: 1 };
