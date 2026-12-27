import test from 'node:test'; import assert from 'node:assert/strict'; import { makeGame, soles } from './H_rig.mjs'; import { Character } from '../src/chars/character.js';
const DIR = process.env.CHARS_DIR || undefined, dt = 1 / 60;
/** 接地している足（いちばん低い点が床から 5mm 以内）の水平の速さ */
function measure(c, T, skip, fn) {
  let a = [], b = [], v = [], low = 9; for (let t = 0; t < T; t += dt) { fn(t); c.update(dt); soles(c, b); if (a.length && t > skip) for (const f of [0, 3]) { let lo = f; for (let k = f; k < f + 3; k++) if (b[k].y < b[lo].y) lo = k; low = Math.min(low, b[lo].y); if (b[lo].y < 0.005 && a[lo].y < 0.005) v.push(Math.hypot(b[lo].x - a[lo].x, b[lo].z - a[lo].z) / dt); } a = b.map((q) => q.clone()); }
  v.sort((x, y) => x - y); return { n: v.length, avg: v.reduce((x, y) => x + y, 0) / (v.length || 1), p90: v[Math.floor(v.length * 0.9)] || 0, low };
}
test('歩き・走りで接地中の足が滑らない（< 0.15 m/s）、床に潜らない', async () => {
  const G = makeGame(DIR), bad = [];
  for (const id of ['ume', 'kiyo', 'jiji', 'wakamono', 'police']) {
    const c = await new Character(G, id, { seed: 3, variant: 0 }).ready; assert.ok(c.loaded, id); assert.ok(c.legs, id + ': 接地処理'); G.scene.add(c.root); c.setLOD(0);
    for (const v of [0.5, 0.95, 1.5, 3.1, 5, 7, 8.6]) { if (v > c.nodes.at(-1).v * 1.2) continue; const m = measure(c, 3, 1, () => { c.setLocomotion({ speed: v }); c.root.position.z += v * dt; }); if (!(m.n > 5 && m.avg < 0.15 && m.p90 < 0.15 && m.low > -0.012)) bad.push(`${id} ${v}m/s ${JSON.stringify(m)}`); }
    const s = measure(c, 3, 1.5, () => c.setLocomotion({ speed: 0 })); if (s.avg > 0.02) bad.push(id + ' 立ち ' + s.avg);
  }
  assert.deepEqual(bad, []);
});
