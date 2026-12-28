import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { HeightGrid, nearestOnLine, trackPoint, SURF } from '../src/world/geom.js';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const w = J('world.json'), hb = fs.readFileSync(new URL('../data/heightmap.bin', import.meta.url)), sf = fs.readFileSync(new URL('../data/surface.bin', import.meta.url));
const H = HeightGrid.fromU16(new Uint16Array(hb.buffer.slice(hb.byteOffset, hb.byteOffset + hb.length)), w.heightmap.min, w.heightmap.max, w.heightmap.size, w.heightmap.cell);
test('heightAt は Rapier heightfield と一致', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init(); const W = new R.World({ x: 0, y: -9.81, z: 0 }), N = w.heightmap.size, a = new Float32Array(N * N);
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
// ---- 第1期の測量図との差分: 拠点・任務・住民・隠し場所・競馬場・線路の座標と高さを保つ
const gz = (f) => zlib.gunzipSync(fs.readFileSync(new URL('../tools/world/' + f, import.meta.url))), V = JSON.parse(gz('village_v1.json.gz'));
const OH = (() => { const b = gz('height_v1.bin.gz'); return HeightGrid.fromU16(new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), V.heightmap.min, V.heightmap.max, 513, 2); })();
const onRiver = (x, z, m = 3) => w.rivers.some((r) => { const p = r.pts.map((q) => [q[0], q[1]]), n = nearestOnLine(p, x, z); return n.d < r.pts[n.i][3] + m; });
test('既存の座標はそのまま', () => { const dr = V.drops.slice(); dr[6] = [67.05, 9.29, -42.98, 67.55, 6.7, -50.1]; /* よろず屋の看板を横切らないよう意図して動かした1本 */ assert.deepEqual(w.drops, dr, 'drops'); for (const k of ['hidden', 'racetrack', 'stairs', 'drives', 'sheds', 'crossings', 'paths', 'loot', 'walls']) assert.deepEqual(w[k], V[k], k); assert.deepEqual(w.railway, V.railway); for (const p of V.plots) if (p.id !== 'h62') { const q = w.plots.find((o) => o.id === p.id); assert.ok(q && q.x === p.x && q.z === p.z && q.y === p.y && q.heading === p.heading && q.model === p.model, p.id); } });
test('任務・拠点・隠し場所の周りの高さは±0.3m', () => {
  const pts = []; const walk = (o) => { if (Array.isArray(o)) { if (o.length === 2 && o.every((v) => typeof v === 'number' && Math.abs(v) < 480 && Math.abs(v) > 2)) pts.push(o); else o.forEach(walk); } else if (o && typeof o === 'object') { if (typeof o.x === 'number' && typeof o.z === 'number') pts.push([o.x, o.z]); Object.values(o).forEach(walk); } };
  walk(J('missions.json')); for (const p of V.plots) if (p.id !== 'h62') pts.push([p.x, p.z]); for (const k in V.hidden) pts.push([V.hidden[k].x, V.hidden[k].z]); for (const s of V.npcSpots) if (s.z < 330) pts.push([s.x, s.z]);
  const bad = []; let n = 0; for (const [x, z] of pts) { if (z > 288 || onRiver(x, z)) continue; n++; const d = H.at(x, z) - OH.at(x, z); if (Math.abs(d) > 0.3) bad.push([x, z, +d.toFixed(2)]); } assert.ok(n > 200, 'n ' + n); assert.deepEqual(bad, []);
});
test('海沿いの任務地点 (92,300) (-88,312) は埋まらず、海にも沈まない', () => { for (const [x, z] of [[92, 300], [-88, 312]]) { const y = H.at(x, z); assert.ok(y > w.sea.level + 1.5, `${x},${z} y ${y}`); assert.ok(Math.abs(H.at(x + 2, z) - H.at(x - 2, z)) < 2.4 && Math.abs(H.at(x, z + 2) - H.at(x, z - 2)) < 2.4, `${x},${z} 急斜面`); } });
test('車線は海・川・崖に出ない', () => { const bad = []; for (const r of w.roads) for (let i = 1; i < r.pts.length; i++) { const p = r.pts[i], a = r.pts[i - 1], l = Math.hypot(p[0] - a[0], p[2] - a[2]) || 1; if (Math.max(Math.abs(p[0]), Math.abs(p[2])) > 472 || w.bridges.some((b) => b.road === r.id && b.pts.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 6))) continue; const nx = -(p[2] - a[2]) / l, nz = (p[0] - a[0]) / l; for (const o of [-1, 1]) { const x = p[0] + nx * o * r.width / 2, z = p[2] + nz * o * r.width / 2, y = H.at(x, z); if (y < w.sea.level + 0.8 || Math.abs(y - p[1]) > 0.5 || onRiver(x, z, 0)) bad.push([r.id, x | 0, z | 0, +(y - p[1]).toFixed(2)]); } if (Math.abs(p[1] - a[1]) / l > 0.2) bad.push([r.id, 'grade', p[0] | 0, p[2] | 0]); } assert.deepEqual(bad.slice(0, 12), []); });
test('橋は水面より上に架かり、端は地面とつながる', () => { for (const b of w.bridges) { const m = b.pts[b.pts.length >> 1], R = w.rivers.find((r) => r.id === b.river), n = nearestOnLine(R.pts.map((q) => [q[0], q[1]]), m[0], m[2]); assert.ok(m[1] - 0.7 > R.pts[n.i][2] + 0.5, `${b.road} 桁下 ${m[1] - R.pts[n.i][2]}`); for (const e of [b.pts[0], b.pts[b.pts.length - 1]]) assert.ok(Math.abs(H.at(e[0], e[2]) - e[1]) < 0.35, `${b.road || 'rail'} 端 ${H.at(e[0], e[2]) - e[1]}`); } });
test('川は下流へ下り、滝と堰は落差を持つ', () => { assert.equal(w.rivers.length, 4); for (const r of w.rivers) for (let i = 1; i < r.pts.length; i++) assert.ok(r.pts[i][2] <= r.pts[i - 1][2] + 0.011, `${r.id} ${i} ${r.pts[i - 1][2]}→${r.pts[i][2]}`); const F = w.rivers.flatMap((r) => r.falls); assert.ok(F.some((f) => f.kind === 'weir')); for (const f of F) assert.ok(f.top > f.bottom, JSON.stringify(f)); });
test('県道は南端で東へ抜け、坑口がある', () => { const p = w.roads.find((r) => r.id === 'pref').pts, e = p[p.length - 1]; assert.ok(e[0] > 465 && e[2] > 300, e.join()); assert.ok(w.portals.filter((q) => q.kind === 'rail').length === 2 && w.portals.some((q) => q.kind === 'road' && q.x > 460 && q.z > 300)); });
test('海は沖へ深くなり、砂浜は遠浅', () => { assert.ok(H.at(-60, 505) < -7 && H.at(-60, 395) > -6.5, `${H.at(-60, 505)} ${H.at(-60, 395)}`); });
