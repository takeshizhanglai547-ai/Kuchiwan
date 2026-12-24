// 姿勢の数値計算（DOM非依存・nodeで試験可）。姿勢 = 骨ごとの局所回転[x,y,z,w] を並べ、末尾に骨盤位置[x,y,z]。
export const FPS = 30;

/** glTFのトラックを等間隔フレームへ焼く。bones: 骨名の列。戻り {name,dur,loop,n,data,stride,meta} */
export function bakeClip(anim, bones, meta = {}) {
  const nb = bones.length, S = nb * 4 + 3, dur = meta.dur || anim.duration, n = Math.max(2, Math.round(dur * FPS) + 1), data = new Float32Array(n * S);
  for (let f = 0; f < n; f++) for (let b = 0; b < nb; b++) data[f * S + b * 4 + 3] = 1;
  for (const tr of anim.tracks) {
    const i = tr.name.lastIndexOf('.'), b = bones.indexOf(tr.name.slice(0, i)), pos = tr.name.slice(i + 1) === 'position'; if (b < 0) continue;
    const T = tr.times, V = tr.values, k = pos ? 3 : 4, off = pos ? nb * 4 : b * 4; let j = 0;
    for (let f = 0; f < n; f++) {
      const t = f / (n - 1) * dur; while (j < T.length - 2 && T[j + 1] <= t) j++;
      const j1 = Math.min(j + 1, T.length - 1), w = j1 === j ? 0 : Math.min(1, Math.max(0, (t - T[j]) / (T[j1] - T[j]))), o = f * S + off; let s = 1;
      if (!pos) { let d = 0; for (let c = 0; c < 4; c++) d += V[j * k + c] * V[j1 * k + c]; if (d < 0) s = -1; }
      let l = 0; for (let c = 0; c < k; c++) { const v = V[j * k + c] * (1 - w) + V[j1 * k + c] * w * s; data[o + c] = v; l += v * v; }
      if (!pos) { l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 4; c++) data[o + c] *= l; if (f > 0) { let d = 0; for (let c = 0; c < 4; c++) d += data[o + c] * data[o - S + c]; if (d < 0) for (let c = 0; c < 4; c++) data[o + c] *= -1; } }
    }
  }
  return { name: anim.name, dur, loop: meta.loop !== false, abs: !!meta.abs, speed: meta.speed || 0, gait: meta.gait || null, n, S, data };
}

/** 位相 u(0..1) の姿勢を out へ */
export function sample(c, u, out) {
  if (c.loop) u -= Math.floor(u); else u = u < 0 ? 0 : u > 1 ? 1 : u;
  const x = u * (c.n - 1), f = Math.min(c.n - 2, x | 0), w = x - f, a = f * c.S, b = a + c.S, D = c.data, e = c.S - 3;
  for (let i = 0; i < c.S; i++) out[i] = D[a + i] + (D[b + i] - D[a + i]) * w;
  for (let i = 0; i < e; i += 4) norm(out, i);
  return out;
}
function norm(o, i) { const l = 1 / (Math.sqrt(o[i] * o[i] + o[i + 1] * o[i + 1] + o[i + 2] * o[i + 2] + o[i + 3] * o[i + 3]) || 1); o[i] *= l; o[i + 1] *= l; o[i + 2] *= l; o[i + 3] *= l; }

/** out ← out と p を w で混ぜる。mask: 骨ごとの重み（骨盤位置は mask があれば触らない） */
export function blend(out, p, w, mask = null) {
  if (w <= 0) return out; const e = out.length - 3;
  for (let i = 0, b = 0; i < e; i += 4, b++) {
    const k = mask ? w * mask[b] : w; if (k <= 0) continue;
    const s = out[i] * p[i] + out[i + 1] * p[i + 1] + out[i + 2] * p[i + 2] + out[i + 3] * p[i + 3] < 0 ? -k : k, q = 1 - k;
    out[i] = out[i] * q + p[i] * s; out[i + 1] = out[i + 1] * q + p[i + 1] * s; out[i + 2] = out[i + 2] * q + p[i + 2] * s; out[i + 3] = out[i + 3] * q + p[i + 3] * s; norm(out, i);
  }
  if (!mask) for (let i = e; i < e + 3; i++) out[i] += (p[i] - out[i]) * w;
  return out;
}

/** out の骨 b に、親座標系での回転 (qx,qy,qz,qw) を前から掛ける */
export function pre(out, b, x, y, z, w) { const i = b * 4, X = out[i], Y = out[i + 1], Z = out[i + 2], W = out[i + 3]; out[i] = w * X + x * W + y * Z - z * Y; out[i + 1] = w * Y - x * Z + y * W + z * X; out[i + 2] = w * Z + x * Y - y * X + z * W; out[i + 3] = w * W - x * X - y * Y - z * Z; }
export const preX = (o, b, a) => pre(o, b, Math.sin(a / 2), 0, 0, Math.cos(a / 2));
export const preY = (o, b, a) => pre(o, b, 0, Math.sin(a / 2), 0, Math.cos(a / 2));
export const preZ = (o, b, a) => pre(o, b, 0, 0, Math.sin(a / 2), Math.cos(a / 2));

/** 移動の段: 速度 v[m/s] → 前後2クリップの配合と、足が滑らない位相速度[周/秒]。nodes=[{v,L,g?}] 昇順。out={a,b,w,idle,rate,g?}。g=歩きの形も混ぜる */
export function gait(nodes, v, out) {
  const s = Math.abs(v), n = nodes.length; let i = 0; while (i < n - 1 && s > nodes[i + 1].v) i++;
  const a = nodes[i], b = nodes[Math.min(i + 1, n - 1)], w = a === b || s <= a.v ? 0 : Math.min(1, (s - a.v) / (b.v - a.v)), L = a.L + (b.L - a.L) * w, x = Math.min(1, s / (nodes[0].v * 0.55));
  out.a = i; out.b = Math.min(i + 1, n - 1); out.w = w; out.idle = 1 - x * x * (3 - 2 * x); out.rate = s < 0.02 ? 0 : Math.min(3.4, Math.max(s, nodes[0].v * 0.4) / L) * (v < 0 ? -1 : 1);
  if (out.g && a.g) for (let j = 0; j < a.g.length; j++) out.g[j] = a.g[j] + (b.g[j] - a.g[j]) * w;
  return out;
}
/** 骨ごとの上半身マスク */
export const upperMask = (bones) => Float32Array.from(bones, (b) => /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(b) ? 1 : b === 'spine_03' ? 0.85 : b === 'spine_02' ? 0.6 : b === 'spine_01' ? 0.3 : b === 'neck_01' || b === 'head' ? 0.65 : 0);
