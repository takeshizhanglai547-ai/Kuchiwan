// 足の接地。運ぶ足の軌道は式で作り、地面に着いた足は世界の同じ所に留める（滑らない）。体が止まれば踏み直してそろえる。
import { Vector3, Quaternion, Matrix4 } from 'three';
/** 歩きの形（anims.py の GAITS と同じ並び）。長さの項目は脚の長さに比例させる */
export const GP = ['duty', 'stride', 'z0', 'width', 'yaw', 'heel', 'toe', 'ho', 'lift', 'kick', 'drive', 'kp', 'knee'];
const LEN = new Set(['stride', 'z0', 'width', 'lift', 'kick', 'drive']), G0 = { duty: 0.62, stride: 0.8, z0: -0.05, width: 0.07, yaw: 6, heel: 20, toe: 38, ho: 0.5, lift: 0.05, kick: 0, drive: 0, kp: 0, knee: 0.12 };
export const gaitVec = (g, k = 1) => Float32Array.from(GP, (n) => (g?.[n] ?? G0[n]) * (LEN.has(n) ? k : 1));
const es = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), PI = Math.PI, RAD = PI / 180, hump = (k) => (k <= 0 || k >= 1 ? 0 : (4 * k * (1 - k)) ** 1.2);

/** 位相 u(0=接地) と接地中に進む距離 S → o.z 前後, o.y 高さ, o.p 足の角度[度], o.k 進み具合, o.on 接地中。anims.py の foot() と同じ式 */
export function foot(u, g, S, o) {
  u -= Math.floor(u); const D = g[0], z0 = g[2]; o.on = u < D;
  if (o.on) { const k = o.k = u / D, h = g[7]; o.z = S * (0.5 - k) + z0; o.y = 0; o.p = -g[5] * (1 - es(k / 0.22)) + g[6] * es((k - h) / (1 - h)); return o; }
  const k = o.k = (u - D) / (1 - D), m = -S * (1 - D) / D, r = S / g[1], a = Math.min(1, 0.35 + 0.65 * r), sb = k < 0.66 ? Math.sin(PI * k / 0.66) : 0, sd = k > 0.3 ? Math.sin(PI * (k - 0.3) / 0.7) : 0, b = sb * sb;
  o.z = S * (es(k) - 0.5) + m * (2 * k * k * k - 3 * k * k + k) + z0; o.y = (g[8] * hump(k) + g[9] * b + g[10] * sd * sd) * a; o.p = g[6] * (1 - es(k / 0.5)) - g[5] * es((k - 0.55) / 0.45) + g[11] * b * a; return o;
}

const V = () => new Vector3(), Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), a0 = V(), a1 = V(), a2 = V(), a3 = V(), d = V(), n = V(), t = V(), kn = V(), pole = V(), piv = V(), up = V(), hip = V(), q0 = new Quaternion(), q1 = new Quaternion(), q2 = new Quaternion(), qp = new Quaternion(), qt = new Quaternion(), qc = new Quaternion(), qf = new Quaternion(), qs = new Quaternion(), qr = new Quaternion(), m1 = new Matrix4(), F = { z: 0, y: 0, p: 0, k: 0, on: false };
const frame = (q, dir, hinge) => { a3.copy(dir).cross(hinge); m1.makeBasis(dir, hinge, a3); return q.setFromRotationMatrix(m1); };   // dir ⊥ hinge
const wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI));
const ANKLE = -0.035;   // かかとの位置（足首から後ろへ）

export class Legs {
  /** rest: 骨名→基準位置, ix: 骨名→番号 */
  constructor(rest, ix) {
    this.w = 0; this.drop = 0; this.calm = 0; this.pel = ix.pelvis; this.side = [];
    for (const [s, sg, ph] of [['l', 1, 0], ['r', -1, 0.5]]) {
      const T = rest['thigh_' + s], C = rest['calf_' + s], A = rest['foot_' + s], B = rest['ball_' + s], r1 = C.clone().sub(T), r2 = A.clone().sub(C), u = A.clone().sub(T).normalize(), z = new Vector3(0, 0, 1).addScaledVector(u, -u.z).normalize(), h = u.clone().cross(z).normalize(), f1 = new Quaternion(), f2 = new Quaternion(); const l1 = r1.length(), l2 = r2.length();
      const e = (r, q) => { const di = r.clone().normalize(), hh = h.clone().addScaledVector(di, -h.dot(di)).normalize(); return frame(q, di, hh).invert(); };
      this.side.push({ sg, ph, it: ix['thigh_' + s], ic: ix['calf_' + s], ia: ix['foot_' + s], ib: ix['ball_' + s], hip: T.clone().sub(rest.pelvis), l1, l2, r1: e(r1, f1), r2: e(r2, f2), ank: A.y, piv: B.clone().sub(A), bh: B.y, x: 0, z: 0, yaw: 0, ox: 0, oz: 0, oy: 0, set: false, on: false, step: 0, tx: 0, ty: 0, tz: 0, fy: 0, fp: 0, err: 0, h0: 0, p0: 0, hs: 0, kn: 0.12, cy: 0, cp: 0, ax: 0, ay: 0, az: 0, v1: r1, v2: r2, q: new Quaternion() });
    }
  }
  reset() { for (const s of this.side) { s.set = false; s.step = 0; } this.w = 0; this.drop = 0; }
  /**
   * P: 姿勢（体の座標）。o: { w 効き0..1, walk 歩き0..1, g 歩きの形, S 接地中に進む距離, u 位相, back 後ずさり, dir 進む向き, face 腰の向き, pos/q/s 体→世界, gx,gz 地面の傾き(体の座標), hard 段差などで離したいとき }
   */
  update(P, dt, o) {
    const e = P.length - 3, i0 = this.pel * 4, walk = o.walk > 0.5; qp.set(P[i0], P[i0 + 1], P[i0 + 2], P[i0 + 3]); qr.copy(o.q); const inv = q0.copy(o.q).invert(), hd = Math.atan2(2 * (o.q.w * o.q.y + o.q.x * o.q.z), 1 - 2 * (o.q.x * o.q.x + o.q.y * o.q.y)), cf = Math.cos(o.face), sf = Math.sin(o.face), cd = Math.cos(o.dir), sd = Math.sin(o.dir); let mx = 0, mz = 0, nb = 0; const stop = !walk && this.walked; this.walked = walk;
    up.set(-o.gx, 1, -o.gz).normalize(); qs.setFromUnitVectors(Y, up);
    for (const s of this.side) {   // 1) 足の置き場（体の座標 tx,tz と高さ・角度）
      let lx, lz, yaw, y = 0, p = 0, on = true, k = 0;
      if (walk) { foot(o.u + s.ph, o.g, o.S, F); const w = s.sg * o.g[3]; lx = w * cf + F.z * sd; lz = -w * sf + F.z * cd; yaw = o.face + s.sg * o.g[4] * RAD; y = F.y; p = F.p; on = F.on; k = F.k; s.kn = o.g[12]; }
      else { this._fk(P, s, e); lx = t.x; lz = t.z; yaw = s.cy; y = Math.max(0, t.y - s.ank); p = s.cp; k = 0; s.kn = 0.14; }   // 立ち姿の動きどおりの足
      a0.set(lx, 0, lz).multiplyScalar(o.s).applyQuaternion(o.q); const wx = a0.x + o.pos.x, wz = a0.z + o.pos.z, wy = yaw + hd; let ex = 0, ez = 0, ey = 0;
      if (!s.set || Math.hypot(s.x - wx, s.z - wz) > 1.2 * o.s) { s.x = wx; s.z = wz; s.yaw = wy; s.set = true; s.on = on; s.ox = s.oz = s.oy = 0; s.step = 0; }
      if (walk) {
        s.step = 0;
        if (on) { ex = s.x - wx; ez = s.z - wz; ey = wrap(s.yaw - wy); const l = Math.hypot(ex, ez), m = 0.20 * o.s; if (l > m) { const r = m / l; ex *= r; ez *= r; } if (Math.abs(ey) > 0.6) ey = Math.sign(ey) * 0.6; s.ox = ex; s.oz = ez; s.oy = ey; }
        else { const r = 1 - es((o.back ? 1 - k : k) / 0.72); ex = s.ox * r; ez = s.oz * r; ey = s.oy * r; }
        s.x = wx + ex; s.z = wz + ez; s.yaw = wy + ey;
      } else {   // 立っている: 置いた所から離れすぎたら片足ずつ踏み直す
        ex = s.x - wx; ez = s.z - wz; ey = wrap(s.yaw - wy); const er = Math.hypot(ex, ez) / o.s, other = this.side[s.sg > 0 ? 1 : 0];
        if (!s.step && !other.step && (er > 0.085 || Math.abs(ey) > 0.42 || (this.calm > 0.35 && (er > 0.022 || Math.abs(ey) > 0.12))) && er + Math.abs(ey) * 0.3 >= other.err * 0.9) { s.step = 1e-4; s.hs = s.h0 = s.p0 = 0; s.ox = ex; s.oz = ez; s.oy = ey; }
        s.err = er + Math.abs(ey) * 0.3;
        if (stop && !s.on) { s.step = s.hs = 0.45; s.h0 = s.ty; s.p0 = s.fp; s.ox = ex / (1 - es(0.45)); s.oz = ez / (1 - es(0.45)); s.oy = ey / (1 - es(0.45)); }   // 足が宙にあるまま止まった: そのまま下ろす
        if (s.step) {
          s.step += dt / 0.27; const h = s.step; if (h >= 1) { s.step = s.hs = s.h0 = s.p0 = 0; s.x = wx; s.z = wz; s.yaw = wy; ex = ez = ey = 0; s.err = 0; }
          else { const r = 1 - es(h), q = 1 - es((h - s.hs) / (1 - s.hs)), l = 0.030 + 0.10 * Math.min(0.3, Math.hypot(s.ox, s.oz)); ex = s.ox * r; ez = s.oz * r; ey = s.oy * r; s.x = wx + ex; s.z = wz + ez; s.yaw = wy + ey; y += s.hs ? s.h0 * q : l * hump(h); p += s.hs ? s.p0 * q : 16 * Math.sin(PI * h) * (1 - h); }
        }
      }
      a0.set(ex, 0, ez).applyQuaternion(inv).multiplyScalar(1 / o.s); s.tx = lx + a0.x; s.tz = lz + a0.z; s.fy = yaw + ey; s.fp = p; s.ty = y; s.on = on; if (!s.step) { mx += a0.x; mz += a0.z; nb++; }
    }
    this.calm = walk ? 0 : this.calm + dt; if (!walk && nb) { P[e] += mx / nb * 0.55 * o.w; P[e + 2] += mz / nb * 0.55 * o.w; }
    // 2) 届かないぶん腰を落とす
    let dr = 0; for (const s of this.side) { this._ankle(s, o); hip.copy(s.hip).applyQuaternion(qp); hip.x += P[e]; hip.y += P[e + 1]; hip.z += P[e + 2]; const L = (s.l1 + s.l2) * 0.995, h2 = (s.ax - hip.x) ** 2 + (s.az - hip.z) ** 2, need = hip.y - s.ay - Math.sqrt(Math.max(1e-6, L * L - h2)); if (need > dr && (s.on || !walk)) dr = need; }
    dr = Math.min(dr, 0.22); this.drop = dr > this.drop ? this.drop + (dr - this.drop) * (1 - Math.exp(-30 * dt)) : this.drop + (dr - this.drop) * (1 - Math.exp(-8 * dt)); P[e + 1] -= this.drop * o.w;
    // 3) 2骨IK
    for (const s of this.side) {
      hip.copy(s.hip).applyQuaternion(qp); hip.x += P[e]; hip.y += P[e + 1]; hip.z += P[e + 2]; t.set(s.ax, s.ay, s.az); d.copy(t).sub(hip); const D = Math.min(Math.max(d.length(), Math.abs(s.l1 - s.l2) + 0.02), (s.l1 + s.l2) * 0.998); d.normalize();
      const fy = s.fy * 0.5 + o.face * 0.5; pole.set(s.sg * s.kn, 0, 1).applyQuaternion(q1.setFromAxisAngle(Y, fy)); pole.addScaledVector(d, -pole.dot(d)).normalize(); const x = (s.l1 * s.l1 - s.l2 * s.l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, s.l1 * s.l1 - x * x)); kn.copy(hip).addScaledVector(d, x).addScaledVector(pole, h); n.copy(d).cross(pole).normalize();
      a1.copy(kn).sub(hip).normalize(); frame(qt, a1, n).multiply(s.r1); a2.copy(hip).addScaledVector(d, D).sub(kn).normalize(); frame(qc, a2, n).multiply(s.r2); qf.copy(s.q);
      this._put(P, s.it, q1.copy(qp).invert().multiply(qt), o.w); this._put(P, s.ic, q1.copy(qt).invert().multiply(qc), o.w); this._put(P, s.ia, q1.copy(qc).invert().multiply(qf), o.w); this._put(P, s.ib, q1.setFromAxisAngle(X, -Math.max(0, s.fp) * 0.9 * RAD), o.w);
    }
  }
  _put(P, i, q, w) { i *= 4; if (w < 1) { q2.set(P[i], P[i + 1], P[i + 2], P[i + 3]).slerp(q, w); q = q2; } P[i] = q.x; P[i + 1] = q.y; P[i + 2] = q.z; P[i + 3] = q.w; }
  /** 置き場と角度 → 足首の位置。つま先立ちは母指球、かかと着地はかかとを軸に回す */
  _ankle(s, o) {
    q1.setFromAxisAngle(Y, s.fy); s.q.copy(q1).multiply(q2.setFromAxisAngle(X, s.fp * RAD)); a1.set(s.tx, s.ty, s.tz);
    if (s.fp > 0) { piv.set(s.piv.x, s.bh, s.piv.z).applyQuaternion(q1); a1.add(piv); piv.copy(s.piv).applyQuaternion(s.q); a1.sub(piv); } else { piv.set(0, 0, ANKLE).applyQuaternion(q1); a1.add(piv); piv.set(0, -s.ank, ANKLE).applyQuaternion(s.q); a1.sub(piv); }
    if (o.gx || o.gz) { const y0 = o.gx * s.tx + o.gz * s.tz; a1.y -= s.ty; a1.x -= s.tx; a1.z -= s.tz; a1.applyQuaternion(qs); a1.x += s.tx; a1.z += s.tz; a1.y += s.ty + y0; s.q.premultiply(qs); }
    s.ax = a1.x; s.ay = a1.y; s.az = a1.z;
  }
  /** 今の姿勢の足首 → t、向き s.cy・角度 s.cp */
  _fk(P, s, e) {
    const g = (i, q) => q.set(P[i * 4], P[i * 4 + 1], P[i * 4 + 2], P[i * 4 + 3]); t.copy(s.hip).applyQuaternion(qp); t.x += P[e]; t.y += P[e + 1]; t.z += P[e + 2]; g(s.it, qt).premultiply(qp); a1.copy(s.v1).applyQuaternion(qt); t.add(a1); g(s.ic, qc).premultiply(qt); a1.copy(s.v2).applyQuaternion(qc); t.add(a1); g(s.ia, qf).premultiply(qc); a1.set(0, 0, 1).applyQuaternion(qf); s.cy = Math.atan2(a1.x, a1.z); s.cp = -Math.asin(Math.max(-1, Math.min(1, a1.y))) / RAD;
    // 足首 → 床の基準点（つま先立ちは母指球から）
    q1.setFromAxisAngle(Y, s.cy); if (s.cp > 0) { piv.copy(s.piv).applyQuaternion(qf); t.add(piv); piv.set(s.piv.x, s.bh, s.piv.z).applyQuaternion(q1); t.sub(piv); t.y += s.ank; } else { piv.set(0, -s.ank, ANKLE).applyQuaternion(qf); t.add(piv); piv.set(0, 0, ANKLE).applyQuaternion(q1); t.sub(piv); t.y += s.ank; }
  }
}
