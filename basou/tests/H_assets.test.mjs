import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { MANIFEST } from '../src/manifest.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), IDS = ['ume', 'kiyo', 'jiji', 'baba', 'oyaji', 'okami', 'wakamono', 'musume', 'police', 'riot', 'saionji', 'worker', 'jockey'];
const read = (f) => fs.readFileSync(path.join(ROOT, f)), json = (b) => JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
const CLIPS = 'idle idle2 talk walk walk_old run run_mad jump fall land roll crouch_idle crouch_walk punch1 punch2 kick swing swing2h throw aim_rifle hit knockdown getup stunned cower handsup sit drive ride_scooter ride_bike dance taiso farm pull phone eat bow cheer swim pickup carry_walk mantle'.split(' ');
test('人物と動きはすべて manifest にあり、合計 3.2MB(gz) 以内', () => { let n = 0; for (const id of ['anims', ...IDS]) { const m = MANIFEST['char_' + id]; assert.ok(m, id); const b = read(m.url); n += zlib.gzipSync(b, { level: 9 }).length; } assert.ok(n < 3.2e6, `gz ${n}`); });
test('必要な動きがそろっている', () => { const names = new Set(json(read('assets/chars/anims.glb')).animations.map((a) => a.name)); assert.deepEqual(CLIPS.filter((c) => !names.has(c)), []); });
test('骨の構成・表情・遠景形状・背丈', () => {
  const an = json(read('assets/chars/anims.glb')).nodes.map((n) => n.name);
  for (const id of IDS) {
    const j = json(read(`assets/chars/${id}.glb`)), bones = j.skins[0].joints.map((i) => j.nodes[i].name); for (const b of bones) assert.ok(an.includes(b), `${id}: ${b}`); const mesh = (n) => j.meshes.find((m) => m.name === n), L0 = mesh('LOD0'), L1 = mesh('LOD1'); assert.ok(L0 && L1, id + ' LOD');
    for (const k of ['smile', 'angry', 'jaw', 'blink']) assert.ok(L0.extras.targetNames.includes(k), `${id}: ${k}`); const tri = (m) => j.accessors[m.primitives[0].indices].count / 3; assert.ok(tri(L0) < 14000 && tri(L1) < 2200, `${id} ${tri(L0)}/${tri(L1)}`);
    const ex = j.scenes[0].extras, a = j.accessors[L0.primitives[0].attributes.POSITION]; assert.ok(ex.height > 1.4 && ex.height < 1.9, id); assert.equal(ex.variants, j.materials.filter((m) => /^v\d/.test(m.name)).length, id); assert.ok(a, id);
  }
});
