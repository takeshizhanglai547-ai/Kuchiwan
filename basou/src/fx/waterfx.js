// 滝の霧・落ち込みと瀬の飛沫・磯と防波堤で砕ける波。fx.js の粒子を使う（追加の描画なし）
const TAU = Math.PI * 2;
export function createWaterFx(game, burst) {
  const rng = game.rng.stream('waterfx'), p = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }, dir = { x: 0, y: 0, z: 0 }, o = { scale: 1, dir: null }; let falls = null, rap = null, surf = null, near = [], cx = 1e9, cz = 1e9, T = 0; const low = game.settings.quality === 'low';
  function setup(hy) {
    falls = []; rap = []; surf = []; for (const r of hy.rivers) { for (const f of r.falls) falls.push({ f, a: 0, b: 0, base: f.bottom, x: f.x, z: f.z }); for (const c of r.chutes || []) falls.push({ f: { h: (c.top - c.bottom) * 0.62, width: c.width, dx: c.dx, dz: c.dz }, a: 0, b: 0, base: c.bottom, x: c.x, z: c.z }); for (let i = 2; i < r.ns - 2; i++) for (let j = 1; j < r.nn - 1; j += 2) { const k = i * r.nn + j; if (r.turb[k] > 170 && r.foam[k] > 170 && Math.hypot(r.u[k], r.v[k]) > 1.7) rap.push({ x: r.x[k], y: r.y[k], z: r.z[k], u: r.u[k], v: r.v[k] }); } }
    const s = hy.head.sea; if (s) { for (const q of s.spray) surf.push({ x: q[0], z: q[1], T: q[2], A: q[3], u: 0, r: 0 }); for (const w of game.data.world.waterRocks || []) if (w[2] > 380 && w[3] > 0.6 && Math.abs(w[1] - s.level) < 1.2) { hy._tap(w[0], w[2]); if (hy.f[1] > 0.35 && hy.f[4] > 0.1) surf.push({ x: w[0], z: w[2], T: hy.f[0], A: hy.f[1], u: 0, r: w[3] }); } }
  }
  return (dt) => {
    const hy = game.world?.water?.hydro; if (!hy || dt <= 0) return; if (!falls) setup(hy); const c = game.camera.position; T += dt;
    if ((c.x - cx) ** 2 + (c.z - cz) ** 2 > 36) { cx = c.x; cz = c.z; near.length = 0; for (const q of rap) if ((q.x - cx) ** 2 + (q.z - cz) ** 2 < 32 * 32) near.push(q); }
    for (const q of falls) { const d2 = (q.x - c.x) ** 2 + (q.z - c.z) ** 2; if (d2 > 110 * 110) continue; const f = q.f, k = Math.min(1.6, 0.35 + f.h * 0.11) * (d2 > 1600 ? 0.5 : 1) * (low ? 0.4 : 1);
      if ((q.a -= dt * k * (2.2 + f.width * 0.55)) < 0) { q.a += 1; const s = rng.sym(0.5) * f.width, w = rng.range(-0.1, 0.5 + f.h * 0.06); p.set(q.x - f.dz * s + f.dx * w, q.base + 0.08, q.z + f.dx * s + f.dz * w); dir.x = f.dx; dir.y = 0.2; dir.z = f.dz; o.dir = dir; o.scale = Math.min(1.5, 0.35 + f.h * 0.10); burst('spray', p, o); }
      if (f.h > 1.4 && (q.b -= dt * k * (f.h > 6 ? 7 : 1.6)) < 0) { q.b += 1; const s = rng.sym(0.6) * f.width; p.set(q.x - f.dz * s + f.dx * 0.6, q.base + 0.4, q.z + f.dx * s + f.dz * 0.6); dir.x = f.dx * 0.7; dir.y = 0.4; dir.z = f.dz * 0.7; o.dir = dir; o.scale = Math.min(2.2, 0.5 + f.h * 0.13); burst('mist', p, o); } }
    if (near.length && rng.next() < dt * Math.min(26, near.length * 0.12) * (low ? 0.4 : 1)) { const q = near[rng.int(0, near.length - 1)]; p.set(q.x, q.y + 0.03, q.z); dir.x = q.u * 0.35; dir.y = 0.5; dir.z = q.v * 0.35; o.dir = dir; o.scale = rng.range(0.16, 0.42); burst('spray', p, o); }
    if (surf.length && c.z > 250) { const P = hy.ph, S0 = TAU / 7.8; for (const q of surf) { const d2 = (q.x - c.x) ** 2 + (q.z - c.z) ** 2; if (d2 > 170 * 170) continue; const n1 = 0.55 * Math.sin(q.x * 0.031 + 1.3 * Math.sin(q.z * 0.021)) + 0.35 * Math.sin(q.x * 0.083 + 2.1 + q.z * 0.05); let u = (P[0] - S0 * q.T + n1) / TAU; u -= Math.floor(u); if (u < q.u && q.u - u > 0.5) { const a = q.A * (0.55 + 0.75 * rng.next()); if (a > 0.32 && rng.next() < (low ? 0.4 : 0.85)) { p.set(q.x + rng.sym(0.8), hy.sm.level + 0.25, q.z + rng.sym(0.8) + q.r * 0.7); dir.x = hy.sm.kx * 0.4; dir.y = 1; dir.z = hy.sm.kz * 0.4; o.dir = dir; o.scale = a * 1.5; burst('surf', p, o); } } q.u = u; } }
  };
}
