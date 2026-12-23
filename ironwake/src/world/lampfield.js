// src/world/lampfield.js — baked field of the yard (owner: arena): which floodlight mast lights a spot, how much
// of it arrives, and how high the static geometry stands there. One 256 x 256 half-float texture over the 512 m
// yard (2 m cells), built once at boot from the colliders and the FX_light mast markers.
//
//   createLampField(cols, lamps) -> DataTexture     r, g  xz offset to the mast (m)
//                                                   b     light level on the slab (0..1, shadowed by structures)
//                                                   a     top of the geometry above the deck (m, -20 = open)
//   cols: [tx,ty,tz, qx,qy,qz,qw, hx,hy,hz] boxes of the GLB; lamps: [{x, z}]
import * as THREE from 'three';
import { LAMP_H } from './worldstate.js';

const N = 256, CELL = 2, HALF = 256, REACH = 46, CORE = 15;

export function createLampField(cols, lamps) {
  const top = new Float32Array(N * N).fill(-20);
  const q = new THREE.Quaternion(), ax = new THREE.Vector3(), az = new THREE.Vector3(), up = new THREE.Vector3();
  for (const c of cols) {
    q.set(c[3], c[4], c[5], c[6]);
    ax.set(1, 0, 0).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q); az.set(0, 0, 1).applyQuaternion(q);
    const hx = Math.abs(c[7]), hy = Math.abs(c[8]), hz = Math.abs(c[9]);
    const ey = Math.abs(ax.y) * hx + Math.abs(up.y) * hy + Math.abs(az.y) * hz, hi = c[1] + ey, lo = c[1] - ey;
    if (lo > 6 || hi < 0.6 || hx * hz < 0.8) continue;             // spans overhead, slabs and poles hide nothing
    const ex = Math.abs(ax.x) * hx + Math.abs(up.x) * hy + Math.abs(az.x) * hz, ez = Math.abs(ax.z) * hx + Math.abs(up.z) * hy + Math.abs(az.z) * hz;
    const i0 = Math.max(0, Math.floor((c[0] - ex + HALF) / CELL)), i1 = Math.min(N - 1, Math.floor((c[0] + ex + HALF) / CELL));
    const j0 = Math.max(0, Math.floor((c[2] - ez + HALF) / CELL)), j1 = Math.min(N - 1, Math.floor((c[2] + ez + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * CELL - HALF - c[0], dz = (j + 0.5) * CELL - HALF - c[2];
      if (Math.abs(dx * ax.x + dz * ax.z) > hx + 1 || Math.abs(dx * az.x + dz * az.z) > hz + 1) continue;
      const k = j * N + i;
      if (hi > top[k]) top[k] = hi;
    }
  }
  /** Is the lamp head visible from the slab at (x, z)? 0..1, soft over a few metres of height. */
  const seen = (x, z, L) => {
    const dx = L.x - x, dz = L.z - z, d = Math.hypot(dx, dz), n = Math.floor(d / CELL);
    let v = 1;
    for (let s = 1; s < n; s++) {
      const f = s / n, i = Math.floor((x + dx * f + HALF) / CELL), j = Math.floor((z + dz * f + HALF) / CELL);
      if (i < 0 || j < 0 || i >= N || j >= N) break;
      v = Math.min(v, 1 - THREE.MathUtils.smoothstep(top[j * N + i] - LAMP_H * f, 0, 3));
      if (v <= 0) break;
    }
    return v;
  };
  const w = new Float32Array(N * N * 4);
  for (const L of lamps) {
    const R = Math.ceil(REACH / CELL), ci = Math.floor((L.x + HALF) / CELL), cj = Math.floor((L.z + HALF) / CELL);
    for (let j = Math.max(0, cj - R); j <= Math.min(N - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(N - 1, ci + R); i++) {
      const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, dx = L.x - x, dz = L.z - z, d = Math.hypot(dx, dz);
      if (d >= REACH) continue;
      const e = Math.pow(1 - (d / REACH) ** 2, 2) / (1 + (d / CORE) ** 2);
      const k = (j * N + i) * 4, W = e ** 4 + 1e-9;                  // the offset follows the strongest mast
      w[k] += dx * W; w[k + 1] += dz * W; w[k + 2] += e * seen(x, z, L); w[k + 3] += W;
    }
  }
  const H = THREE.DataUtils.toHalfFloat, data = new Uint16Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    const s = w[k * 4 + 3] || 1;
    data[k * 4] = H(w[k * 4] / s); data[k * 4 + 1] = H(w[k * 4 + 1] / s); data[k * 4 + 2] = H(Math.min(1.4, w[k * 4 + 2])); data[k * 4 + 3] = H(top[k]);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.name = 'lampfield'; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}
