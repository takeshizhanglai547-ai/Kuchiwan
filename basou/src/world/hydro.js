// 水の計算（DOM/three 非依存）: data/water.bin の読込、川の水面・流速、海の波。GPU側と同じ式を CPU でも解く。
import { clamp, smooth } from './geom.js';
const TAU = Math.PI * 2;
/** 海の波の定数。GLSL は waveGLSL() が同じ値から組み立てる */
export const SEA = {
  sw: [{ P: 7.8, a: 0.27 }, { P: 5.9, a: 0.12 }, { P: 4.3, a: 0.075 }],
  // 風波: 向き(ラジアン, 0=+x) 波長 振幅
  chop: [{ d: -1.35, L: 9.5, a: 0.050 }, { d: -1.95, L: 5.9, a: 0.034 }, { d: -0.72, L: 3.9, a: 0.021 }, { d: -2.5, L: 2.6, a: 0.012 }].map((c) => ({ ...c, kx: Math.cos(c.d) * TAU / c.L, kz: Math.sin(c.d) * TAU / c.L, w: Math.sqrt(9.81 * TAU / c.L) })),
};
const S = SEA.sw.map((s) => TAU / s.P), GW = S[0] / 3.3; const f = (v) => { const s = v.toFixed(6); return s.includes('.') ? s : s + '.'; };
/** 時刻t → 位相(0..2π)。[うねり3, 群, 風波4] 倍精度で畳んでから GPU へ渡す */
export function phases(t, out) { for (let i = 0; i < 3; i++) out[i] = (S[i] * t) % TAU; out[3] = (GW * t) % TAU; for (let i = 0; i < 4; i++) out[4 + i] = (SEA.chop[i].w * t) % TAU; return out; }
/** 頂点・断片で共用。bsSeaTap: s1=[T, 遮蔽A, 岸までの距離, 岸での到達時刻Ts] s2=[水深, 浜らしさ, 濁り, 海か] */
export const waveGLSL = (m) => /* glsl */`
uniform highp sampler2D tS1, tS2; uniform float uPh[ 8 ]; uniform float uSeaY;
void bsSeaTap( vec2 p, out vec4 a, out vec4 b ) { vec2 q = clamp( ( p - vec2( ${f(m.x0)}, ${f(m.z0)} ) ) / ${f(m.cell)}, vec2( 0. ), vec2( ${f(m.nx - 1.001)}, ${f(m.nz - 1.001)} ) ); ivec2 i = ivec2( q ); vec2 f = fract( q ); 
  a = mix( mix( texelFetch( tS1, i, 0 ), texelFetch( tS1, i + ivec2( 1, 0 ), 0 ), f.x ), mix( texelFetch( tS1, i + ivec2( 0, 1 ), 0 ), texelFetch( tS1, i + ivec2( 1, 1 ), 0 ), f.x ), f.y );
  b = mix( mix( texelFetch( tS2, i, 0 ), texelFetch( tS2, i + ivec2( 1, 0 ), 0 ), f.x ), mix( texelFetch( tS2, i + ivec2( 0, 1 ), 0 ), texelFetch( tS2, i + ivec2( 1, 1 ), 0 ), f.x ), f.y );
  float o = smoothstep( ${f(m.z0 + (m.nz - 1) * m.cell - 60)}, ${f(m.z0 + (m.nz - 1) * m.cell - 4)}, p.y ); float pl = ( ${f(m.kx)} * p.x + ${f(m.kz)} * ( p.y - 600. ) ) / ${f(m.c0)} + 12.; a.x = mix( a.x, pl, o ); a.y = mix( a.y, 1., o ); b.x = mix( b.x, 14., o ); a.z = mix( a.z, 300., o ); }
/** 戻り値: 高さ。w1=[砕け度, 位相(0..1, 波頭=0), 遡上の高さ, 遡上の位相] */
float bsSea( vec2 p, vec4 a, vec4 b, out vec4 w1 ) {
  float dep = b.x, d = a.z, n1 = .55 * sin( p.x * .031 + 1.3 * sin( p.y * .021 ) ) + .35 * sin( p.x * .083 + 2.1 + p.y * .05 );
  float t1 = uPh[0] - ${f(S[0])} * a.x + n1, t2 = uPh[1] - ${f(S[1])} * a.x + 1.7 * n1 + 1., t3 = uPh[2] - ${f(S[2])} * a.x + 2.6 * n1 + 2.4;
  float grp = .80 + .30 * sin( uPh[3] - ${f(GW)} * a.x + p.x * .013 ), dm = max( dep, .02 ), sho = clamp( pow( 9. / max( dep, .3 ), .25 ), 1., 1.9 );
  float ar = ${f(SEA.sw[0].a)} * a.y * grp * sho, lim = .36 * dm, am = min( ar, lim ), s = smoothstep( .25, .95, ar / lim );
  float th = t1 + .62 * s * cos( t1 ), q = .5 + .5 * cos( th ), pr = mix( cos( th ), 2. * q * q * q - .625, s ), dk = min( 1., dm / 3. );
  float h = am * pr + a.y * dk * ( ${f(SEA.sw[1].a)} * cos( t2 ) + ${f(SEA.sw[2].a)} * cos( t3 ) );
  float ck = ( .25 + .75 * a.y ) * smoothstep( .15, 2.4, dep ); h += ck * ( ${SEA.chop.map((c, i) => `${f(c.a)} * sin( ${f(c.kx)} * p.x + ${f(c.kz)} * p.y - uPh[${4 + i}] )`).join(' + ')} );
  float ts = uPh[0] - ${f(S[0])} * a.w + n1, u = fract( ts / 6.2831853 + .92 ), rm = ( .10 + .30 * b.y ) * max( a.y, .12 ) * ( .80 + .30 * sin( uPh[3] - ${f(GW)} * a.w + p.x * .013 ) ) * ( .86 + .14 * sin( p.x * .37 + 1.7 * sin( p.x * .11 ) ) );
  float r = rm * ( u < .3 ? sin( u / .3 * 1.5707963 ) : .5 + .5 * cos( ( u - .3 ) / .7 * 3.14159265 ) ); h += r * exp( - max( d, 0. ) / 5. );
  w1 = vec4( smoothstep( .55, 1., ar / lim ) * smoothstep( 9., 3., dep ), fract( th / 6.2831853 ), rm, u ); return h; }
`;
/** RGBA32F 用の2枚と、CPU参照を作る */
export function seaFields(m, buf, base, H) {
  const n = m.nx * m.nz, u16 = (o) => new Uint16Array(buf, base + o, n), u8 = (o) => new Uint8Array(buf, base + o, n), T = u16(m.T), TS = u16(m.TS), D = u16(m.D), A = u8(m.A), B = u8(m.B), P = u8(m.P), Wm = u8(m.W), k = m.tmax / 65535, a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const o = i * 4, x = m.x0 + (i % m.nx) * m.cell, z = m.z0 + (i / m.nx | 0) * m.cell, d = D[i] / 100 - 300; a[o] = T[i] * k; a[o + 1] = A[i] / 255; a[o + 2] = d; a[o + 3] = TS[i] * k; let h = H.at(clamp(x, -511.9, 511.9), Math.min(z, 511.9)); if (z > 511) h -= (z - 511) * 0.05; b[o] = clamp(m.level - h, -30, 30); b[o + 1] = B[i] / 255; b[o + 2] = P[i] / 255; b[o + 3] = Wm[i] / 255; }
  return { a, b };
}
export class Hydro {
  constructor(buf, H) {
    this.H = H; this.ph = new Float64Array(8); this.t = 0; const dv = new DataView(buf), L = dv.getUint32(0, true); this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L))); const base = this.base = 4 + L; this.buf = buf; this.rivers = [];
    for (const r of this.head.rivers) { const n = r.ns * r.nn, q = { ...r, s: new Float32Array(buf, base + r.S, r.ns), x: new Float32Array(n), z: new Float32Array(n), y: new Float32Array(n), u: new Float32Array(n), v: new Float32Array(n), foam: new Uint8Array(buf, base + r.F, n), turb: new Uint8Array(buf, base + r.Q, n), shore: new Uint8Array(buf, base + r.B, n), fade: new Uint8Array(buf, base + r.A, n), sea: new Uint8Array(buf, base + r.K, n) }; const X = new Uint16Array(buf, base + r.X, n), Z = new Uint16Array(buf, base + r.Z, n), Y = new Uint16Array(buf, base + r.Y, n), U = new Uint8Array(buf, base + r.U, n), V = new Uint8Array(buf, base + r.V, n); for (let i = 0; i < n; i++) { q.x[i] = X[i] / 65535 * 1200 - 600; q.z[i] = Z[i] / 65535 * 1200 - 600; q.y[i] = r.y0 + Y[i] / 65535 * (r.y1 - r.y0); q.u[i] = (U[i] - 128) / 127 * 6; q.v[i] = (V[i] - 128) / 127 * 6; } q.brk = new Set(r.falls.map((f) => f.row)); q.falls = r.falls.map((f) => ({ ...f, h: f.top - f.bottom, data: new Float32Array(buf, base + f.off, f.m * f.n * 4) })); this.rivers.push(q); }
    // 位置→川の行の索引（2m格子）
    const N = this.N = 512, id = this.cellR = new Uint8Array(N * N), row = this.cellI = new Uint16Array(N * N), best = new Float32Array(N * N).fill(1e9); this.rivers.forEach((r, ri) => { const c = r.nn >> 1; for (let i = 0; i < r.ns; i++) for (let j = 0; j < r.nn; j++) { const k = i * r.nn + j, cx = Math.floor((r.x[k] + 512) / 2), cz = Math.floor((r.z[k] + 512) / 2); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = cx + a, q = cz + b; if (p < 0 || q < 0 || p >= N || q >= N) continue; const m = q * N + p, d = Math.hypot(p * 2 - 511 - r.x[k], q * 2 - 511 - r.z[k]) + Math.abs(j - c) * 0.02 + ri * 0.4; if (d < best[m]) { best[m] = d; id[m] = ri + 1; row[m] = i; } } } });
    if (this.head.sea) { this.sm = this.head.sea; const s = seaFields(this.sm, buf, base, H); this.sa = s.a; this.sb = s.b; }
    this.q = { r: null, i: 0, j: 0, t: 0, n: 0, y: 0, u: 0, v: 0, sea: 0, foam: 0 }; this.f = new Float64Array(8);
  }
  setTime(t) { if (t !== this.t || !t) { this.t = t; phases(t, this.ph); } }
  /** 川の格子上の位置。無ければ null（返り値は使い回し） */
  river(x, z) {
    const N = this.N, cx = Math.floor((x + 512) / 2), cz = Math.floor((z + 512) / 2); if (cx < 0 || cz < 0 || cx >= N || cz >= N) return null; const m = cz * N + cx, id = this.cellR[m]; if (!id) return null;
    const r = this.rivers[id - 1], nn = r.nn; let i = clamp(this.cellI[m], 0, r.ns - 2); const side = (i) => { const a = i * nn, b = a + nn - 1; return (r.x[b] - r.x[a]) * (z - r.z[a]) - (r.z[b] - r.z[a]) * (x - r.x[a]); }; // 行iの線の下流側で正/負
    const k0 = i * nn, up = side(i), dn = side(i + 1), c = nn >> 1, dir = Math.sign((r.x[k0 + nn - 1] - r.x[k0]) * (r.z[k0 + nn + c] - r.z[k0 + c]) - (r.z[k0 + nn - 1] - r.z[k0]) * (r.x[k0 + nn + c] - r.x[k0 + c])) || 1; let a = up * dir, b = dn * dir; void b;
    for (let q = 0; q < 14; q++) { if (a < 0 && i > 0) { i--; a = side(i) * dir; } else if (i < r.ns - 2 && (b = side(i + 1) * dir) >= 0) { i++; a = b; } else break; } if (a < 0) return null; b = side(i + 1) * dir; if (b > 0) return null;
    const la = Math.hypot(r.x[i * nn + nn - 1] - r.x[i * nn], r.z[i * nn + nn - 1] - r.z[i * nn]), k = i * nn, l = k + nn, lb = Math.hypot(r.x[l + nn - 1] - r.x[l], r.z[l + nn - 1] - r.z[l]); a /= la; b /= -lb; const t = a / Math.max(1e-6, a + b), x0 = r.x[k] + (r.x[l] - r.x[k]) * t, z0 = r.z[k] + (r.z[l] - r.z[k]) * t, x1 = r.x[k + nn - 1] + (r.x[l + nn - 1] - r.x[k + nn - 1]) * t, z1 = r.z[k + nn - 1] + (r.z[l + nn - 1] - r.z[k + nn - 1]) * t, dx = x1 - x0, dz = z1 - z0, n = ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1); if (n < 0 || n > 1) return null;
    const jf = Math.min(nn - 1.001, n * (nn - 1)), j = jf | 0, w = jf - j, o = this.q, bl = (a) => (a[k + j] * (1 - w) + a[k + j + 1] * w) * (1 - t) + (a[l + j] * (1 - w) + a[l + j + 1] * w) * t; o.r = r; o.i = i; o.j = j; o.t = t; o.n = n; const br = r.brk.has(i); if (br) { const q = t < 0.5 ? k : l; o.y = r.y[q + j]; } else o.y = bl(r.y); o.u = bl(r.u); o.v = bl(r.v); o.sea = bl(r.sea) / 255; o.foam = bl(r.foam) / 255; o.fade = bl(r.fade) / 255; if (r.id !== this.rivers[0].id && o.fade < 0.35) { o.y += 0; } return o;
  }
  _tap(x, z) { const m = this.sm, F = this.f; if (!m) return false; const qx = clamp((x - m.x0) / m.cell, 0, m.nx - 1.001), qz = clamp((z - m.z0) / m.cell, 0, m.nz - 1.001), i = qx | 0, j = qz | 0, u = qx - i, v = qz - j, k = (j * m.nx + i) * 4, r = m.nx * 4, w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v; for (let c = 0; c < 4; c++) { F[c] = this.sa[k + c] * w0 + this.sa[k + 4 + c] * w1 + this.sa[k + r + c] * w2 + this.sa[k + r + 4 + c] * w3; F[4 + c] = this.sb[k + c] * w0 + this.sb[k + 4 + c] * w1 + this.sb[k + r + c] * w2 + this.sb[k + r + 4 + c] * w3; } const ze = m.z0 + (m.nz - 1) * m.cell, o = smooth(ze - 60, ze - 4, z); if (o > 0) { F[0] += ((m.kx * x + m.kz * (z - 600)) / m.c0 + 12 - F[0]) * o; F[1] += (1 - F[1]) * o; F[4] += (14 - F[4]) * o; F[2] += (300 - F[2]) * o; } return true; }
  /** 海面の高さ（海でなければ null）。GLSL の bsSea と同じ式 */
  sea(x, z) {
    if (!this.sm || z < this.sm.z0) return null; this._tap(x, z); const F = this.f, P = this.ph, T = F[0], A = F[1], d = F[2], Ts = F[3], dep = F[4]; if (F[7] < 0.5) return null;
    const n1 = 0.55 * Math.sin(x * 0.031 + 1.3 * Math.sin(z * 0.021)) + 0.35 * Math.sin(x * 0.083 + 2.1 + z * 0.05), t1 = P[0] - S[0] * T + n1, t2 = P[1] - S[1] * T + 1.7 * n1 + 1, t3 = P[2] - S[2] * T + 2.6 * n1 + 2.4, grp = 0.8 + 0.3 * Math.sin(P[3] - GW * T + x * 0.013), dm = Math.max(dep, 0.02), sho = clamp(Math.pow(9 / Math.max(dep, 0.3), 0.25), 1, 1.9), ar = SEA.sw[0].a * A * grp * sho, lim = 0.36 * dm, am = Math.min(ar, lim), s = smooth(0.25, 0.95, ar / lim), th = t1 + 0.62 * s * Math.cos(t1), q = 0.5 + 0.5 * Math.cos(th), pr = Math.cos(th) * (1 - s) + (2 * q * q * q - 0.625) * s, dk = Math.min(1, dm / 3);
    let h = am * pr + A * dk * (SEA.sw[1].a * Math.cos(t2) + SEA.sw[2].a * Math.cos(t3)); const ck = (0.25 + 0.75 * A) * smooth(0.15, 2.4, dep); for (let i = 0; i < 4; i++) { const c = SEA.chop[i]; h += ck * c.a * Math.sin(c.kx * x + c.kz * z - P[4 + i]); }
    const ts = P[0] - S[0] * Ts + n1; let u = ts / TAU + 0.92; u -= Math.floor(u); const rm = (0.1 + 0.3 * F[5]) * Math.max(A, 0.12) * (0.8 + 0.3 * Math.sin(P[3] - GW * Ts + x * 0.013)) * (0.86 + 0.14 * Math.sin(x * 0.37 + 1.7 * Math.sin(x * 0.11))), r = rm * (u < 0.3 ? Math.sin(u / 0.3 * Math.PI / 2) : 0.5 + 0.5 * Math.cos((u - 0.3) / 0.7 * Math.PI)); h += r * Math.exp(-Math.max(d, 0) / 5); this.crest = th; this.runMax = rm; return this.sm.level + h;
  }
  /** 水面: {y, kind}。kind 'river'|'sea'。乾いていれば null */
  at(x, z) {
    const g = this.H.at(x, z), r = this.river(x, z); let y = null, k = null; if (r && r.y > g - 0.0) { y = r.y; k = 'river'; if (r.sea > 0.001) { const s = this.sea(x, z); if (s != null) { y += (s - y) * r.sea; if (r.sea > 0.6) k = 'sea'; } } if (y < g) y = null; }
    if (y == null) { const s = this.sea(x, z); if (s != null && s > g) { y = s; k = 'sea'; } } this.kind = y == null ? null : k; return y;
  }
  /** 流速 m/s。海では寄せ引き＋沖の押し戻し */
  flow(x, z, out) {
    out.x = out.z = 0; const y = this.at(x, z); if (y == null) return out; if (this.kind === 'river') { const q = this.q; out.x = q.u; out.z = q.v; return out; }
    const F = this.f; if (this.sm) { this._tap(x, z); const e = 1.5, t0 = F[0], A = F[1], dep = Math.max(0.3, F[4]); this._tap(x + e, z); const gx = F[0] - t0; this._tap(x, z + e); const gz = F[0] - t0, l = Math.hypot(gx, gz) || 1, a = Math.cos(this.crest || 0) * Math.sqrt(9.81 / dep) * 0.26 * A * smooth(9, 1, dep) * 1.1; out.x = gx / l * a; out.z = gz / l * a; } const o = smooth(468, 505, z); out.z -= o * 3.4; const e = Math.max(0, Math.abs(x) - 478) / 30; out.x -= Math.sign(x) * Math.min(1, e) * 3; return out;
  }
}
