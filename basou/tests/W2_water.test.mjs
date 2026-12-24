import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { Hydro, waveGLSL, SEA, phases } from '../src/world/hydro.js'; import { HeightGrid } from '../src/world/geom.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = (n) => { const b = fs.readFileSync(`${ROOT}/data/${n}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, W = JSON.parse(fs.readFileSync(`${ROOT}/data/world.json`, 'utf8'));
const hm = W.heightmap, H = new HeightGrid(hm.size, hm.cell); new Uint16Array(rd('heightmap.bin')).forEach((v, i) => { H.h[i] = hm.min + v * (hm.max - hm.min) / 65535; }); const hy = new Hydro(rd('water.bin'), H);
test('water.bin: 2MB(gzip)以内・全ての川と海がある', () => { assert.ok(zlib.gzipSync(fs.readFileSync(`${ROOT}/data/water.bin`)).length < 2e6); assert.deepEqual(hy.rivers.map((r) => r.id).sort(), W.rivers.map((r) => r.id).sort()); assert.ok(hy.sm); });
test('water.bin は今の地形から作られている（違ったら node tools/gen_water.mjs）', () => { const h = createHash('sha1').update(fs.readFileSync(`${ROOT}/data/heightmap.bin`)).update(JSON.stringify([W.rivers, W.sea, W.waterRocks, W.bridges])).digest('hex').slice(0, 12); assert.equal(hy.head.src, h); });
test('川筋の水面は world.json の水面と合い、流れは下流を向く', () => {
  let n = 0, miss = 0, dry = 0, back = 0; const f = { x: 0, z: 0 }; hy.setTime(5); for (const r of W.rivers) for (let i = 4; i < r.pts.length - 4; i += 3) {
    const p = r.pts[i], q = r.pts[i + 1], b = r.pts[i - 1]; if (p[2] < -2.6 || r.falls?.some((a) => Math.hypot(a.x - p[0], a.z - p[1]) < 7)) continue; n++; const y = hy.at(p[0], p[1]), g = H.at(p[0], p[1]), d = p[2] - g; if (y == null) { dry++; continue; }
    if (d > 0.04 && d < p[4] * 1.4 + 0.3 && Math.abs(y - p[2]) > 0.45) miss++; assert.ok(y - g < p[4] * 2 + 1.4, `${r.id} ${i}: 水が川床から浮いている ${(y - g).toFixed(2)}m`); hy.flow(p[0], p[1], f); const dx = q[0] - b[0], dz = q[1] - b[1], l = Math.hypot(dx, dz); if ((f.x * dx + f.z * dz) / l < 0) back++; }
  assert.ok(n > 150, n); assert.ok(dry / n < 0.05, `干上がり ${dry}/${n}`); assert.ok(miss / n < 0.05, `水面の食い違い ${miss}/${n}`); assert.ok(back / n < 0.05, `逆流 ${back}/${n}`);
});
test('海: 有限・連続・平均は海面・沖では岸へ戻す・陸は null', () => {
  let s = 0, n = 0; const f = { x: 0, z: 0 }; for (let t = 0; t < 60; t += 0.5) { hy.setTime(t); const a = hy.at(-40, 440), b = hy.at(-40.05, 440); assert.ok(Number.isFinite(a) && Math.abs(a - b) < 0.05); assert.ok(Math.abs(a + 3) < 1.2); s += a; n++; } assert.ok(Math.abs(s / n + 3) < 0.12, s / n); assert.equal(hy.at(-40, 300), null); assert.equal(hy.kind, null);
  hy.at(-40, 440); assert.equal(hy.kind, 'sea'); hy.flow(-40, 503, f); assert.ok(f.z < -2.5, f.z); hy.setTime(1e5); assert.ok(Math.abs(hy.at(-40, 440) + 3) < 1.2);
});
// GLSL の式を JS へ書き換えて実行し、CPU と同じ高さになるかを見る
test('頂点シェーダの波と CPU の波が一致', () => {
  const src = waveGLSL(hy.sm), body = src.slice(src.indexOf('float bsSea(')), js = body.slice(body.indexOf('{') + 1, body.lastIndexOf('}')).replace(/w1 = vec4\([\s\S]*?\);\s*return/, 'return').replace(/\bfloat\s+/g, 'let ').replace(/\b(sin|cos|pow|exp|max|min|abs)\s*\(/g, 'Math.$1(').replace(/(^|[^\w.])(\d+)\.(?=[^\d]|$)/g, '$1$2.0');
  const fn = new Function('p', 'a', 'b', 'uPh', 'clamp', 'smoothstep', 'mix', 'fract', js), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, fr = (x) => x - Math.floor(x); let n = 0, e = 0;
  for (const t of [0, 3.3, 71.7]) { hy.setTime(t); for (let x = -480; x < 480; x += 23) for (let z = 385; z < 440; z += 5) { const y = hy.sea(x, z); if (y == null) continue; const F = hy.f, g = hy.sm.level + fn({ x, y: z }, { x: F[0], y: F[1], z: F[2], w: F[3] }, { x: F[4], y: F[5], z: F[6], w: F[7] }, hy.ph, clamp, ss, mix, fr); e = Math.max(e, Math.abs(g - y)); n++; } }
  assert.ok(n > 500, n); assert.ok(e < 0.02, `最大差 ${e}`); assert.equal(phases(1, new Float64Array(8)).length, 4 + SEA.chop.length);
});
const { makeGame } = await import('./P_sim.mjs');
const sea = () => ({ heightAt: (x, z) => (z > 10 ? -8 : 0), surfaceAt: () => 'asphalt', waterHeightAt: (x, z) => (z > 10 ? -0.4 : null), waterFlowAt: (x, z, o) => { o.x = z > 10 ? 1 : 0; o.z = 0; return o; } });
const pool = (g) => { g.physics.addStaticBox({ x: 0, y: -1, z: -40, hx: 200, hy: 1, hz: 50 }); g.physics.addStaticBox({ x: 0, y: -9, z: 200, hx: 200, hy: 1, hz: 250 }); };
test('泳ぐ人は流れに運ばれる', async () => { const g = await makeGame({ world: sea() }); pool(g); const p = g.player; p.teleport(0, 25, 0); g.step(120); const x = p.pos.x; assert.ok(p.swimming); g.step(120); assert.ok(p.pos.x - x > 0.9, p.pos.x - x); });
test('車は浮いてから沈み、エンジンが止まる', async () => {
  const g = await makeGame({ world: sea() }); pool(g); const v = g.vehicles.spawn('keitora', { x: 0, z: 30 }); v.body.setTranslation({ x: 0, y: -0.6, z: 30 }, true); g.player.enterVehicle(v); g.step(150); const y1 = v.cur.p.y; assert.ok(y1 > -2.2, '浮く ' + y1); assert.ok(v.flooded); g.step(1500); assert.ok(v.cur.p.y < -5, '沈む ' + v.cur.p.y); assert.equal(g.player.vehicle, null); assert.ok(g.player.swimming); assert.deepEqual(g.faults(), []);
});
