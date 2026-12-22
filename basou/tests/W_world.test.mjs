import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
import { HeightGrid, nearestOnLine, trackPoint, SURF } from '../src/world/geom.js';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const w = J('world.json'), hb = fs.readFileSync(new URL('../data/heightmap.bin', import.meta.url)), sf = fs.readFileSync(new URL('../data/surface.bin', import.meta.url));
const H = HeightGrid.fromU16(new Uint16Array(hb.buffer.slice(hb.byteOffset, hb.byteOffset + hb.length)), w.heightmap.min, w.heightmap.max);
test('heightAt は Rapier heightfield と一致', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init(); const W = new R.World({ x: 0, y: -9.81, z: 0 }), N = 513, a = new Float32Array(N * N);
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) a[x * N + z] = H.h[z * N + x];
  W.createCollider(R.ColliderDesc.heightfield(N - 1, N - 1, a, { x: 1024, y: 1, z: 1024 })); W.step(); let mx = 0;
  for (let i = 0; i < 400; i++) { const x = -480 + (i * 37.13) % 960, z = -480 + (i * 71.77) % 960, h = W.castRay(new R.Ray({ x, y: 300, z }, { x: 0, y: -1, z: 0 }), 600, true); mx = Math.max(mx, Math.abs(300 - h.timeOfImpact - H.at(x, z))); }
  assert.ok(mx < 0.02, 'max diff ' + mx);
});
test('建物は浮かず埋まらず、道路に載らない', () => {
  for (const p of w.plots) {
    const s = Math.sin(p.heading), c = Math.cos(p.heading); let lo = 9, hi = -9;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, 1]]) { const x = p.x + a * p.w / 2 * c + b * p.d / 2 * s, z = p.z - a * p.w / 2 * s + b * p.d / 2 * c, d = H.at(x, z) - p.y; lo = Math.min(lo, d); hi = Math.max(hi, d); for (const r of w.roads) assert.ok(nearestOnLine(r.pts, x, z).d > r.width / 2, `${p.id} on ${r.id}`); }
    assert.ok(lo > -0.45 && hi < 0.35, `${p.id} ${lo.toFixed(2)} ${hi.toFixed(2)}`);
  }
});
test('道路は地形に沿う', () => { for (const r of w.roads) for (const p of r.pts) { if (w.bridges.some((b) => b.road === r.id && b.pts.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 6))) continue; const d = H.at(p[0], p[2]) - p[1]; assert.ok(Math.abs(d) < 0.45, `${r.id} ${p} ${d.toFixed(2)}`); } });
test('小物は道路上に無い', () => { const bad = []; for (const id in w.instances) { if (id === 'crossing') continue; for (const i of w.instances[id]) for (const r of w.roads) if (nearestOnLine(r.pts, i[0], i[2]).d < r.width / 2) bad.push(id + ' ' + r.id); } assert.deepEqual(bad, []); });
test('建物同士が重ならない', () => { const P = w.plots; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j], d = Math.hypot(a.x - b.x, a.z - b.z); assert.ok(d > (Math.min(a.w, a.d) + Math.min(b.w, b.d)) / 2, a.id + ' ' + b.id); } });
test('田んぼは水平', () => { for (const f of w.fields) { const cx = f.poly.reduce((s, p) => s + p[0], 0) / 4, cz = f.poly.reduce((s, p) => s + p[1], 0) / 4; assert.ok(Math.abs(H.at(cx, cz) - f.level) < 0.5, `${cx},${cz} ${H.at(cx, cz)} ${f.level}`); } });
test('トラックは閉じる', () => { const a = trackPoint(w.racetrack, 0), b = trackPoint(w.racetrack, 0.99999); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.1); });
